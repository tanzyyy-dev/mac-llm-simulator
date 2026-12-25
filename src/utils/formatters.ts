import type { Currency, Locale, NumericRange, WorkloadSimulationResult } from '@/types';

export function formatPrice(
  priceUsd: number | null,
  priceJpy: number | null,
  currency: Currency,
  locale: Locale,
): string {
  if (currency === 'JPY') {
    if (priceJpy === null) return locale === 'ja' ? '価格不明（旧機種）' : 'Price unknown';
    return `¥${Math.round(priceJpy).toLocaleString('ja-JP')}`;
  }
  if (priceUsd === null) return locale === 'ja' ? '価格不明（旧機種）' : 'Price unknown';
  return `$${Math.round(priceUsd).toLocaleString('en-US')}`;
}

export function formatPriceDelta(
  deltaUsd: number | null,
  deltaJpy: number | null,
  currency: Currency,
): string {
  const val = currency === 'JPY' ? deltaJpy : deltaUsd;
  if (val === null) return '—';
  if (val === 0) return currency === 'JPY' ? '±¥0' : '±$0';
  const sign = val > 0 ? '+' : '-';
  const abs = Math.abs(Math.round(val));
  return currency === 'JPY' ? `${sign}¥${abs.toLocaleString('ja-JP')}` : `${sign}$${abs.toLocaleString('en-US')}`;
}

export function formatGiB(gib: number, digits = 1): string {
  return `${gib.toFixed(digits)} GiB`;
}

export function formatStorageGB(gb: number): string {
  if (gb >= 1000) {
    const tb = gb / 1000;
    return `${Number.isInteger(tb) ? tb : tb.toFixed(1)} TB`;
  }
  return `${Math.round(gb)} GB`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`;
  if (seconds < 60) return `${seconds.toFixed(1)} s`;
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  if (mins < 60) return `${mins}m ${rem}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export function formatRange(range: NumericRange | null | undefined, unit: string, digits = 1): string {
  if (!range) return '—';
  const fmt = (v: number) => (v >= 100 ? Math.round(v).toLocaleString() : v.toFixed(digits));
  if (unit === 's') {
    return `${formatDuration(range.low)} – ${formatDuration(range.high)}`;
  }
  return `${fmt(range.low)}–${fmt(range.high)} ${unit}`.trim();
}

export function exportComparisonCsv(
  results: WorkloadSimulationResult[],
  currency: Currency,
  locale: Locale,
): string {
  const headers = [
    'Configuration',
    'SoC',
    'Unified Memory (GiB)',
    'Memory Bandwidth (GB/s)',
    'SSD (GB)',
    'Cooling',
    `Price (${currency})`,
    'Overall Status',
    'Confidence',
    'Total Allocated (GiB)',
    'Free Memory (GiB)',
    'GPU Working Set Limit (GiB)',
    'Workload Time Mid (s)',
    'Performance Score',
    'Primary Bottleneck',
  ];

  const escape = (val: string | number | null) => {
    const s = val === null ? '' : String(val);
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const rows = results.map((r) => [
    locale === 'ja' ? r.config.labelJa : r.config.label,
    r.soc.name,
    r.config.memoryGiB,
    r.soc.memoryBandwidthGBs,
    r.config.storageGB,
    r.macFamily.cooling,
    currency === 'JPY' ? r.config.priceJpy ?? 'Unknown' : r.config.priceUsd ?? 'Unknown',
    r.overallStatus,
    r.overallConfidence,
    r.memory.totalAllocatedGiB.toFixed(2),
    r.memory.freeMemoryGiB.toFixed(2),
    r.memory.gpuWorkingSetLimitGiB.toFixed(2),
    r.totalWorkloadSec ? r.totalWorkloadSec.mid.toFixed(2) : 'Unknown',
    r.normalizedPerformanceScore ?? 'Unknown',
    locale === 'ja' ? r.primaryBottleneckJa : r.primaryBottleneck,
  ]);

  return [headers.map(escape).join(','), ...rows.map((row) => row.map(escape).join(','))].join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
