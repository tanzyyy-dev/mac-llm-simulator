import type {
  CompatibilityStatus,
  ConfidenceLevel,
  ModelCategory,
  OperationalMode,
  RecommendationProfile,
} from '@/schemas';
import type { Locale } from '@/types';

export interface Translations {
  appTagline: string;
  modes: {
    build: string;
    simulate: string;
    race: string;
    create: string;
    explore: string;
    compare: string;
    models: string;
  };
  views: {
    mac3d: string;
    memory3d: string;
    flow3d: string;
    landscape3d: string;
    charts2d: string;
  };
  categories: Record<ModelCategory, string>;
  opModes: Record<OperationalMode, { label: string; desc: string }>;
  statuses: Record<CompatibilityStatus, { label: string; short: string }>;
  confidences: Record<ConfidenceLevel, string>;
  profiles: Record<RecommendationProfile, string>;
  nav: {
    presets: string;
    share: string;
    copied: string;
    exportJson: string;
    guide: string;
    dataSources: string;
    updated: string;
    toggleTheme: string;
    force2D: string;
    enable3D: string;
  };
  workloadStudio: {
    title: string;
    searchPlaceholder: string;
    addModel: string;
    activeModels: string;
    emptyModels: string;
    operationalMode: string;
    budgetLimit: string;
    noBudgetLimit: string;
    systemMemory: string;
    osMemory: string;
    residentApps: string;
    safetyMargin: string;
    wiredLimitOverride: string;
    wiredLimitHint: string;
    keepLoaded: string;
    unloadAfter: string;
    quantization: string;
    backend: string;
    contextLength: string;
    inputTokens: string;
    outputTokens: string;
    batchSize: string;
    kvPrecision: string;
    imagesAttached: string;
    resolution: string;
    steps: string;
    durationSec: string;
    fps: string;
    sampleRate: string;
    docCount: string;
    inputTokensPerDoc: string;
  };
  configurator: {
    title: string;
    btoNotice: string;
    recommendationsTitle: string;
    macFamily: string;
    socBin: string;
    unifiedMemory: string;
    ssdStorage: string;
    includeLegacy: string;
    currentLineup: string;
    legacyOwned: string;
    explodedView: string;
    schematicBadge: string;
    conceptualFlowBadge: string;
    paretoFrontier: string;
    upgradeImpactTitle: string;
    newlyUnlocked: string;
    newlyBlocked: string;
    noModelDelta: string;
    deltaVsRecommended: string;
    resetToRecommended: string;
  };
  inspector: {
    title: string;
    purchasePrice: string;
    priceDelta: string;
    totalMemory: string;
    memoryHeadroom: string;
    gpuLimit: string;
    storageNeeded: string;
    verdict: string;
    confidence: string;
    bottleneck: string;
    modelPredictions: string;
    predictedRangeLabel: string;
    rationale: string;
    caveats: string;
    addToCompare: string;
    inCompare: string;
    methodologyBtn: string;
    thresholdsTitle: string;
    pipelineTitle: string;
    analyticsDrawer: string;
    shortfall: string;
    cooling: string;
    bandwidth: string;
  };
  compare: {
    title: string;
    subtitle: string;
    exportCsv: string;
    clearAll: string;
    addCurrent: string;
    emptyState: string;
    setAsBaseline: string;
    baseline: string;
    remove: string;
    upgradeDelta: string;
    metrics: {
      price: string;
      soc: string;
      memory: string;
      bandwidth: string;
      ssd: string;
      cooling: string;
      status: string;
      headroom: string;
      workloadTime: string;
      valueScore: string;
      portability: string;
    };
  };
  explorer: {
    title: string;
    subtitle: string;
    allCategories: string;
    allStatuses: string;
    params: string;
    architecture: string;
    license: string;
    status: string;
    source: string;
    inWorkload: string;
    addToWorkload: string;
  };
  exploreMyMac: {
    bannerTitle: string;
    bannerDesc: string;
    compatibilityMatrix: string;
    addToSimulator: string;
    filterFits: string;
    showAll: string;
  };
  guide: {
    title: string;
    intro: string;
    steps: Array<{ title: string; body: string }>;
    close: string;
  };
  mobileTabs: {
    workload: string;
    workspace: string;
    inspector: string;
  };
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  ja: {
    appTagline: 'Your Mac. Your AI. Your Possibilities.',
    modes: {
      build: 'Build',
      simulate: 'Simulate',
      race: 'Race',
      create: 'Create',
      explore: 'Explore',
      compare: 'Compare',
      models: 'Models',
    },
    views: {
      mac3d: 'Mac 3D',
      memory3d: 'メモリ空間 3D',
      flow3d: '推論フロー',
      landscape3d: '性能マップ 3D',
      charts2d: '分析チャート',
    },
    categories: {
      language: '言語 (LLM)',
      vision_multimodal: '画像理解・VLM',
      image_generation: '画像生成',
      video_generation: '動画生成',
      music_generation: '音楽生成',
      audio_speech: '音声認識・合成',
      embedding_reranking: '埋め込み・検索',
    },
    opModes: {
      sequential: {
        label: 'Sequential',
        desc: '1モデルずつロード・アンロードして順次実行（最大負荷モデル基準でメモリ計算）',
      },
      resident: {
        label: 'Resident',
        desc: '複数モデルをメモリ常駐させて即座に切替（全ウェイト＋アクティブ実行分を合算）',
      },
      concurrent: {
        label: 'Concurrent',
        desc: '複数モデルを同時実行（全メモリ合算＋帯域幅・GPU演算資源の競合を反映）',
      },
      pipeline: {
        label: 'Pipeline',
        desc: '一連のステージを順次処理（ステージごとの保持／解放設定でピークメモリが変化）',
      },
    },
    statuses: {
      comfortable: { label: 'Comfortable（快適）', short: '快適' },
      runnable: { label: 'Runnable（実行可能）', short: '実行可能' },
      tight: { label: 'Tight（余力少）', short: '余力少' },
      constrained: { label: 'Constrained（制約大）', short: '制約大' },
      insufficient_memory: { label: 'Insufficient Memory（メモリ不足）', short: 'メモリ不足' },
      unsupported: { label: 'Unsupported（非対応）', short: '非対応' },
      unverified: { label: 'Unverified（未検証）', short: '未検証' },
    },
    confidences: {
      measured: 'Measured（実測）',
      interpolated: 'Interpolated（補間）',
      estimated: 'Estimated（理論推定）',
      unknown: 'Unknown（推定不能）',
    },
    profiles: {
      minimum_cost: '最安構成',
      best_value: '費用対性能',
      balanced: 'バランス推奨',
      performance: '性能重視',
      headroom: 'メモリ余力重視',
      portable: '携帯性重視',
      desktop: '据え置き重視',
    },
    nav: {
      presets: 'プリセット',
      share: 'URL共有',
      copied: 'コピー完了',
      exportJson: 'JSON出力',
      guide: '使い方',
      dataSources: '出典・根拠',
      updated: 'データ更新',
      toggleTheme: 'テーマ切替',
      force2D: '2D軽量表示',
      enable3D: '3D表示',
    },
    workloadStudio: {
      title: 'Workload Studio',
      searchPlaceholder: 'AIモデルを検索（例: Qwen, FLUX, Whisper…）',
      addModel: '追加',
      activeModels: '選択中のワークロード',
      emptyModels: 'モデルを1つ以上追加してシミュレーションを開始してください。',
      operationalMode: '運用モード',
      budgetLimit: '予算上限',
      noBudgetLimit: '上限なし',
      systemMemory: 'システム・Metalメモリ設定',
      osMemory: 'macOS 使用メモリ',
      residentApps: '常駐アプリ（ブラウザ/IDE等）',
      safetyMargin: '安全マージン',
      wiredLimitOverride: 'sysctl iogpu.wired_limit_mb 引き上げを仮定',
      wiredLimitHint: '既定のMetal GPU上限（66–75%）を超えて割り当てる上級者向け設定です。OS領域を圧迫するリスクがあります。',
      keepLoaded: '処理後もメモリ保持',
      unloadAfter: '処理後にアンロード',
      quantization: '量子化 / 精度',
      backend: '推論バックエンド',
      contextLength: 'コンテキスト長',
      inputTokens: '入力トークン',
      outputTokens: '出力トークン',
      batchSize: 'バッチサイズ',
      kvPrecision: 'KVキャッシュ精度',
      imagesAttached: '入力画像枚数',
      resolution: '解像度',
      steps: '推論ステップ数',
      durationSec: '生成/音声長 (秒)',
      fps: 'フレームレート (fps)',
      sampleRate: 'サンプルレート',
      docCount: 'ドキュメント数',
      inputTokensPerDoc: '1文書あたりトークン',
    },
    configurator: {
      title: 'Mac構成カスタマイザー',
      btoNotice: 'Apple SiliconのSoC・ユニファイドメモリ・SSDは購入後に増設できません（工場出荷時BTO構成）。',
      recommendationsTitle: '自動推奨構成（Pareto最適化）',
      macFamily: '機種',
      socBin: 'SoC / コア構成',
      unifiedMemory: 'ユニファイドメモリ',
      ssdStorage: 'SSDストレージ',
      includeLegacy: '過去世代・所有機種を含める',
      currentLineup: '現行販売モデル',
      legacyOwned: '過去世代（所有機種評価用）',
      explodedView: '分解ビュー',
      schematicBadge: '模式的内部構造（非公式の概念モデル）',
      conceptualFlowBadge: '概念的ハードウェア処理フロー（実機トレースではありません）',
      paretoFrontier: 'Pareto最適フロンティア',
      upgradeImpactTitle: '推奨基準からの変更インパクト',
      newlyUnlocked: '新たに実行可能になるモデル',
      newlyBlocked: '実行不可になるモデル',
      noModelDelta: '実行可能なカタログモデルの変化はありません',
      deltaVsRecommended: '推奨構成比',
      resetToRecommended: '推奨へ戻す',
    },
    inspector: {
      title: 'Simulation Inspector',
      purchasePrice: '構成価格',
      priceDelta: '推奨構成との差額',
      totalMemory: '推定総メモリ使用量',
      memoryHeadroom: '空きメモリ余力',
      gpuLimit: 'Metal GPU上限',
      storageNeeded: '必要SSD容量（モデル計）',
      verdict: '総合動作可否',
      confidence: '推定信頼性',
      bottleneck: '主要ボトルネック',
      modelPredictions: 'モデル別シミュレーション結果',
      predictedRangeLabel: '予測範囲（統計的信頼区間ではなく物理・実測ベースの推定幅）',
      rationale: '推奨・評価の根拠',
      caveats: '制約・注意点',
      addToCompare: '比較リストへ追加',
      inCompare: '比較に追加済み',
      methodologyBtn: '計算根拠・閾値を確認',
      thresholdsTitle: '判定閾値設定',
      pipelineTitle: 'パイプライン処理ステップ',
      analyticsDrawer: '詳細テレメトリ・チャート分析',
      shortfall: '不足メモリ量',
      cooling: '冷却方式',
      bandwidth: 'メモリ帯域幅',
    },
    compare: {
      title: 'Compare Macs — 構成の横断比較',
      subtitle: '現在のマルチモデルワークロードに対して、複数のMac構成を価格・性能・余力・解放モデルで横並び比較します。',
      exportCsv: 'CSVエクスポート',
      clearAll: 'クリア',
      addCurrent: '現在の構成を追加',
      emptyState: '比較するMac構成がまだありません。「現在の構成を追加」または推奨構成から追加してください。',
      setAsBaseline: '基準にする',
      baseline: '比較基準',
      remove: '削除',
      upgradeDelta: '基準からのアップグレード効果',
      metrics: {
        price: '購入価格',
        soc: 'SoC / GPU',
        memory: 'ユニファイドメモリ',
        bandwidth: 'メモリ帯域幅',
        ssd: 'SSD容量',
        cooling: '冷却方式',
        status: '総合動作可否',
        headroom: 'メモリ余力',
        workloadTime: 'ワークロード完了時間',
        valueScore: '費用対性能指数',
        portability: '携帯性スコア',
      },
    },
    explorer: {
      title: 'Model Explorer — 対応AIモデル図鑑',
      subtitle: 'Apple Siliconでローカル実行される主要オープンウェイトモデルをカテゴリ・アーキテクチャ・必要メモリ・検証状況で探索できます。',
      allCategories: '全カテゴリ',
      allStatuses: '全ステータス',
      params: 'パラメータ数',
      architecture: '構造',
      license: 'ライセンス',
      status: 'Apple Silicon検証',
      source: '出典',
      inWorkload: '追加済み',
      addToWorkload: 'ワークロードに追加',
    },
    exploreMyMac: {
      bannerTitle: '所有・検討中のMacで動かせるAIモデルを診断',
      bannerDesc: '上部または中央のカスタマイザーで過去世代（M1/M2/M3/M4）を含む任意のMac構成を選ぶと、全25モデルの単独実行可否と予測性能を一覧表示します。',
      compatibilityMatrix: 'このMacでのモデル別実行可否一覧',
      addToSimulator: '構成に追加して検証',
      filterFits: '実行可能なモデルのみ',
      showAll: '全モデル表示',
    },
    guide: {
      title: 'Silicon Lab クイックガイド',
      intro: 'Silicon Labは、複数のローカルAIモデルをApple Silicon搭載Macで運用する際のメモリ要件・推論性能・費用対効果を科学的にシミュレーションするツールです。',
      steps: [
        {
          title: '1. 動かしたいAIモデルを組み合わせる',
          body: '左のWorkload Studioから言語・VLM・画像・動画・音楽・音声・埋め込みモデルを複数選択し、Sequential / Resident / Concurrent / Pipelineの運用方式を設定します。',
        },
        {
          title: '2. 自動推奨と3D空間で理解する',
          body: '中央のSilicon WorkspaceでPareto最適化された推奨Macを確認し、3D Macモデル（分解ビュー対応）・立体メモリ空間・推論フロー・3D性能マップでボトルネックを直感的に把握できます。',
        },
        {
          title: '3. 実在するBTO構成をカスタマイズ＆比較',
          body: 'SoCやメモリ容量を変更すると価格差・余力・新たに解放されるモデルが即座に更新されます。複数構成を比較リストに保存しCSV出力やURL共有も可能です。',
        },
      ],
      close: 'シミュレーションを始める',
    },
    mobileTabs: {
      workload: 'モデル選択',
      workspace: '3D・Mac構成',
      inspector: '分析結果',
    },
  },
  en: {
    appTagline: 'Your Mac. Your AI. Your Possibilities.',
    modes: {
      build: 'Build',
      simulate: 'Simulate',
      race: 'Race',
      create: 'Create',
      explore: 'Explore',
      compare: 'Compare',
      models: 'Models',
    },
    views: {
      mac3d: 'Mac 3D',
      memory3d: 'Memory 3D',
      flow3d: 'Inference Flow',
      landscape3d: 'Landscape 3D',
      charts2d: '2D Charts',
    },
    categories: {
      language: 'Language (LLM)',
      vision_multimodal: 'Vision & Multimodal',
      image_generation: 'Image Generation',
      video_generation: 'Video Generation',
      music_generation: 'Music Generation',
      audio_speech: 'Audio & Speech',
      embedding_reranking: 'Embedding & Rerank',
    },
    opModes: {
      sequential: {
        label: 'Sequential',
        desc: 'Load one model at a time and unload after completion (sized to peak single workload).',
      },
      resident: {
        label: 'Resident',
        desc: 'Keep all model weights resident in unified memory for instant switching + peak active scratchpad.',
      },
      concurrent: {
        label: 'Concurrent',
        desc: 'Run all models simultaneously (full combined memory + shared bandwidth & GPU compute contention).',
      },
      pipeline: {
        label: 'Pipeline',
        desc: 'Execute ordered stages sequentially; peak memory adapts to each stage’s keep-loaded toggle.',
      },
    },
    statuses: {
      comfortable: { label: 'Comfortable', short: 'Comfortable' },
      runnable: { label: 'Runnable', short: 'Runnable' },
      tight: { label: 'Tight Headroom', short: 'Tight' },
      constrained: { label: 'Constrained', short: 'Constrained' },
      insufficient_memory: { label: 'Insufficient Memory', short: 'OOM' },
      unsupported: { label: 'Unsupported', short: 'Unsupported' },
      unverified: { label: 'Unverified', short: 'Unverified' },
    },
    confidences: {
      measured: 'Measured',
      interpolated: 'Interpolated',
      estimated: 'Estimated',
      unknown: 'Unknown',
    },
    profiles: {
      minimum_cost: 'Minimum Cost',
      best_value: 'Best Value',
      balanced: 'Balanced',
      performance: 'Performance',
      headroom: 'Headroom',
      portable: 'Portable',
      desktop: 'Desktop',
    },
    nav: {
      presets: 'Presets',
      share: 'Share URL',
      copied: 'Copied',
      exportJson: 'Export JSON',
      guide: 'Guide',
      dataSources: 'Sources',
      updated: 'Data',
      toggleTheme: 'Theme',
      force2D: '2D Lite',
      enable3D: '3D Mode',
    },
    workloadStudio: {
      title: 'Workload Studio',
      searchPlaceholder: 'Search AI models (Qwen, FLUX, Whisper…)',
      addModel: 'Add',
      activeModels: 'Active Workload Stack',
      emptyModels: 'Add one or more AI models to begin simulation.',
      operationalMode: 'Operational Mode',
      budgetLimit: 'Budget Ceiling',
      noBudgetLimit: 'No limit',
      systemMemory: 'System & Metal Memory Settings',
      osMemory: 'macOS Reserved Memory',
      residentApps: 'Resident Apps (Browser/IDE)',
      safetyMargin: 'Safety Margin',
      wiredLimitOverride: 'Assume sysctl iogpu.wired_limit_mb override',
      wiredLimitHint: 'Overrides default macOS Metal GPU limit (66–75%). Risk of starving macOS if set too aggressively.',
      keepLoaded: 'Keep loaded',
      unloadAfter: 'Unload after step',
      quantization: 'Quantization / Precision',
      backend: 'Inference Backend',
      contextLength: 'Context Length',
      inputTokens: 'Input Tokens',
      outputTokens: 'Output Tokens',
      batchSize: 'Batch Size',
      kvPrecision: 'KV Cache Precision',
      imagesAttached: 'Attached Images',
      resolution: 'Resolution',
      steps: 'Inference Steps',
      durationSec: 'Duration (sec)',
      fps: 'Frame Rate (fps)',
      sampleRate: 'Sample Rate',
      docCount: 'Documents',
      inputTokensPerDoc: 'Tokens / Document',
    },
    configurator: {
      title: 'Mac BTO Configurator',
      btoNotice: 'Apple Silicon SoC, Unified Memory, and internal SSD are factory Build-to-Order and cannot be upgraded after purchase.',
      recommendationsTitle: 'Auto-Recommended Configurations (Pareto Optimized)',
      macFamily: 'Mac Model',
      socBin: 'SoC / Core Bin',
      unifiedMemory: 'Unified Memory',
      ssdStorage: 'SSD Storage',
      includeLegacy: 'Include legacy / owned Macs',
      currentLineup: 'Current Lineup',
      legacyOwned: 'Legacy (Owned Mac Evaluation)',
      explodedView: 'Exploded View',
      schematicBadge: 'Schematic Internal Representation (Conceptual)',
      conceptualFlowBadge: 'Conceptual Hardware Flow (Not a Live Hardware Trace)',
      paretoFrontier: 'Pareto Frontier',
      upgradeImpactTitle: 'Impact vs Recommended Baseline',
      newlyUnlocked: 'Newly Runnable Catalog Models',
      newlyBlocked: 'Models No Longer Runnable',
      noModelDelta: 'No change in runnable catalog models',
      deltaVsRecommended: 'vs Recommended',
      resetToRecommended: 'Reset to Recommended',
    },
    inspector: {
      title: 'Simulation Inspector',
      purchasePrice: 'Configured Price',
      priceDelta: 'Delta vs Recommended',
      totalMemory: 'Estimated Total Memory',
      memoryHeadroom: 'Free Memory Headroom',
      gpuLimit: 'Metal GPU Limit',
      storageNeeded: 'Model SSD Footprint',
      verdict: 'Compatibility Verdict',
      confidence: 'Data Confidence',
      bottleneck: 'Primary Bottleneck',
      modelPredictions: 'Per-Model Predictions',
      predictedRangeLabel: 'Estimated range (physics/benchmark spread — not a statistical confidence interval)',
      rationale: 'Recommendation Rationale',
      caveats: 'Limitations & Caveats',
      addToCompare: 'Add to Compare',
      inCompare: 'In Compare',
      methodologyBtn: 'Formulas & Thresholds',
      thresholdsTitle: 'Verdict Thresholds',
      pipelineTitle: 'Pipeline Stage Timeline',
      analyticsDrawer: 'Detailed Telemetry & Charts',
      shortfall: 'Memory Shortfall',
      cooling: 'Thermal Cooling',
      bandwidth: 'Memory Bandwidth',
    },
    compare: {
      title: 'Compare Macs — Cross-Configuration Analysis',
      subtitle: 'Evaluate multiple Mac configurations side-by-side across price, throughput, memory headroom, and newly unlocked models.',
      exportCsv: 'Export CSV',
      clearAll: 'Clear',
      addCurrent: 'Add Current Mac',
      emptyState: 'No saved Mac configurations yet. Add your current Mac or pick recommended builds.',
      setAsBaseline: 'Set Baseline',
      baseline: 'Baseline',
      remove: 'Remove',
      upgradeDelta: 'Upgrade Impact vs Baseline',
      metrics: {
        price: 'Purchase Price',
        soc: 'SoC / GPU',
        memory: 'Unified Memory',
        bandwidth: 'Memory Bandwidth',
        ssd: 'SSD Capacity',
        cooling: 'Cooling',
        status: 'Overall Verdict',
        headroom: 'Free Headroom',
        workloadTime: 'Workload Turnaround',
        valueScore: 'Value Index',
        portability: 'Portability Score',
      },
    },
    explorer: {
      title: 'Model Explorer — Local AI Catalog',
      subtitle: 'Browse curated open-weight models across all 7 categories with architecture geometry, memory needs, and Apple Silicon verification status.',
      allCategories: 'All Categories',
      allStatuses: 'All Statuses',
      params: 'Parameters',
      architecture: 'Architecture',
      license: 'License',
      status: 'Apple Silicon Status',
      source: 'Source',
      inWorkload: 'Selected',
      addToWorkload: 'Add to Workload',
    },
    exploreMyMac: {
      bannerTitle: 'Inspect What Runs on Your Current or Planned Mac',
      bannerDesc: 'Select any Apple Silicon Mac (including legacy M1/M2/M3/M4 machines) in the configurator to evaluate every model in the catalog.',
      compatibilityMatrix: 'Model Compatibility Matrix for Selected Mac',
      addToSimulator: 'Add to Active Workload',
      filterFits: 'Runnable Only',
      showAll: 'All Models',
    },
    guide: {
      title: 'Silicon Lab Quick Guide',
      intro: 'Silicon Lab simulates multi-model local AI workloads on Apple Silicon Macs with transparent unified memory math, cited benchmarks, and Pareto BTO optimization.',
      steps: [
        {
          title: '1. Compose Your Multi-Model Workload',
          body: 'Select models across Language, Vision, Image, Video, Music, Audio, and Embeddings in Workload Studio and switch between Sequential, Resident, Concurrent, and Pipeline modes.',
        },
        {
          title: '2. Explore in Interactive 3D & Pareto Maps',
          body: 'Inspect auto-recommended Pareto builds alongside the 3D Mac viewer (with schematic Exploded View), Volumetric Unified Memory chamber, Inference Flow, and 3D Performance Landscape.',
        },
        {
          title: '3. Customize Valid BTO Specs & Compare',
          body: 'Adjust SoC, Unified Memory, and SSD within real Apple BTO rules to see live price deltas, newly unlocked models, and side-by-side comparisons with CSV/JSON/URL export.',
        },
      ],
      close: 'Start Simulating',
    },
    mobileTabs: {
      workload: 'Workload',
      workspace: '3D & Mac',
      inspector: 'Inspector',
    },
  },
};
