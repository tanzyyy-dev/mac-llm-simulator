import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, ScatterChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TooltipComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { Currency, LandscapePoint, Locale, WorkloadSimulationResult } from '@/types';
import { formatPrice } from '@/utils/formatters';
import { isRunnableStatus } from '@/engine';

echarts.use([
  BarChart,
  LineChart,
  ScatterChart,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TooltipComponent,
  CanvasRenderer,
]);

function useEChart(option: echarts.EChartsCoreOption, onClick?: (params: { data?: unknown }) => void) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const instance = echarts.init(containerRef.current, undefined, { renderer: 'canvas' });
    chartRef.current = instance;

    const ro = new ResizeObserver(() => {
      instance.resize();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      instance.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = chartRef.current;
    if (!instance) return;
    instance.setOption(option, true);
    instance.off('click');
    if (onClick) {
      instance.on('click', onClick as never);
    }
  }, [option, onClick]);

  return containerRef;
}

export function MemoryBreakdownChart({
  simulation,
  locale,
  theme,
}: {
  simulation: WorkloadSimulationResult;
  locale: Locale;
  theme: 'dark' | 'light';
}) {
  const { memory } = simulation;
  const textColor = theme === 'dark' ? '#CBD5E1' : '#334155';
  const gridColor = theme === 'dark' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.1)';

  const option: echarts.EChartsCoreOption = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: theme === 'dark' ? '#0F172A' : '#FFFFFF',
      borderColor: theme === 'dark' ? '#334155' : '#CBD5E1',
      textStyle: { color: textColor, fontSize: 12 },
    },
    legend: {
      bottom: 0,
      textStyle: { color: textColor, fontSize: 12 },
      itemWidth: 10,
      itemHeight: 10,
    },
    grid: { left: 12, right: 20, top: 18, bottom: 48, containLabel: true },
    xAxis: {
      type: 'value',
      name: 'GiB',
      max: Math.ceil(Math.max(memory.physicalMemoryGiB, memory.totalAllocatedGiB) * 1.05),
      axisLabel: { color: textColor, fontSize: 12 },
      splitLine: { lineStyle: { color: gridColor } },
    },
    yAxis: {
      type: 'category',
      data: [locale === 'ja' ? 'メモリ構成' : 'Allocation'],
      axisLabel: { color: textColor, fontSize: 12 },
    },
    series: [
      {
        name: locale === 'ja' ? 'ウェイト' : 'Weights',
        type: 'bar',
        stack: 'mem',
        data: [memory.modelWeightsGiB],
        itemStyle: { color: '#3B82F6' },
      },
      {
        name: 'KV Cache',
        type: 'bar',
        stack: 'mem',
        data: [memory.kvCacheGiB],
        itemStyle: { color: '#22D3EE' },
      },
      {
        name: locale === 'ja' ? 'アクティベーション' : 'Activations',
        type: 'bar',
        stack: 'mem',
        data: [Number((memory.activationsGiB + memory.intermediateTensorsGiB).toFixed(2))],
        itemStyle: { color: '#8B5CF6' },
      },
      {
        name: 'Runtime/Metal',
        type: 'bar',
        stack: 'mem',
        data: [Number((memory.runtimeOverheadGiB + memory.metalBuffersGiB).toFixed(2))],
        itemStyle: { color: '#0284C7' },
      },
      {
        name: locale === 'ja' ? 'OS + 常駐アプリ' : 'OS + Apps',
        type: 'bar',
        stack: 'mem',
        data: [Number((memory.osMemoryGiB + memory.residentAppsGiB + memory.safetyMarginGiB).toFixed(2))],
        itemStyle: { color: '#64748B' },
        markLine: {
          symbol: 'none',
          lineStyle: { type: 'dashed', width: 2 },
          data: [
            {
              xAxis: memory.gpuWorkingSetLimitGiB,
              lineStyle: { color: '#38BDF8' },
              label: { formatter: `GPU ${memory.gpuWorkingSetLimitGiB.toFixed(0)}G`, color: '#38BDF8', fontSize: 12 },
            },
            {
              xAxis: memory.physicalMemoryGiB,
              lineStyle: { color: '#F43F5E' },
              label: { formatter: `RAM ${memory.physicalMemoryGiB}G`, color: '#F43F5E', fontSize: 12 },
            },
          ],
        },
      },
    ],
  };

  const ref = useEChart(option);
  return <div ref={ref} className="h-44 w-full" />;
}

export function ParetoScatter2DChart({
  landscape,
  selectedConfigId,
  onSelectConfig,
  currency,
  locale,
  theme,
}: {
  landscape: LandscapePoint[];
  selectedConfigId: string;
  onSelectConfig: (point: LandscapePoint) => void;
  currency: Currency;
  locale: Locale;
  theme: 'dark' | 'light';
}) {
  const textColor = theme === 'dark' ? '#CBD5E1' : '#334155';
  const gridColor = theme === 'dark' ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';

  const getPrice = (p: LandscapePoint) => (currency === 'JPY' ? p.priceJpy : p.priceUsd);

  const runnableData = landscape
    .filter((p) => isRunnableStatus(p.simulation.overallStatus))
    .map((p) => ({
      value: [getPrice(p), p.performanceValue ?? Math.max(0, p.headroomGiB)],
      point: p,
      symbolSize: p.config.id === selectedConfigId ? 18 : p.isParetoOptimal ? 13 : 9,
      itemStyle: {
        color:
          p.config.id === selectedConfigId
            ? '#3B82F6'
            : p.isParetoOptimal
              ? '#06B6D4'
              : '#8B5CF6',
        borderColor: p.config.id === selectedConfigId ? '#FFFFFF' : 'transparent',
        borderWidth: p.config.id === selectedConfigId ? 2 : 0,
      },
    }));

  const oomData = landscape
    .filter((p) => !isRunnableStatus(p.simulation.overallStatus))
    .map((p) => ({
      value: [getPrice(p), p.performanceValue ?? 0],
      point: p,
      symbolSize: 7,
      itemStyle: { color: '#64748B', opacity: 0.4 },
    }));

  const paretoLine = landscape
    .filter((p) => p.isParetoOptimal && isRunnableStatus(p.simulation.overallStatus))
    .sort((a, b) => a.priceUsd - b.priceUsd)
    .map((p) => [getPrice(p), p.performanceValue ?? Math.max(0, p.headroomGiB)]);

  const option: echarts.EChartsCoreOption = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      backgroundColor: theme === 'dark' ? '#0F172A' : '#FFFFFF',
      borderColor: theme === 'dark' ? '#334155' : '#CBD5E1',
      textStyle: { color: textColor, fontSize: 12 },
      formatter: (params: { data?: { point?: LandscapePoint } }) => {
        const pt = params.data?.point;
        if (!pt) return '';
        return `
          <div style="font-family:monospace">
            <div style="font-weight:700">${locale === 'ja' ? pt.config.labelJa : pt.config.label}</div>
            <div>${formatPrice(pt.priceUsd, pt.priceJpy, currency, locale)}</div>
            <div>${locale === 'ja' ? '余力' : 'Headroom'}: ${pt.headroomGiB.toFixed(1)} GiB</div>
            <div>${pt.isParetoOptimal ? '★ Pareto Optimal' : pt.simulation.overallStatus}</div>
          </div>
        `;
      },
    },
    grid: { left: 16, right: 20, top: 20, bottom: 32, containLabel: true },
    xAxis: {
      type: 'value',
      name: currency,
      axisLabel: {
        color: textColor,
        fontSize: 12,
        formatter: (v: number) => (currency === 'JPY' ? `¥${Math.round(v / 10000)}万` : `$${v}`),
      },
      splitLine: { lineStyle: { color: gridColor } },
    },
    yAxis: {
      type: 'value',
      name: locale === 'ja' ? '性能指数' : 'Perf Index',
      axisLabel: { color: textColor, fontSize: 12 },
      splitLine: { lineStyle: { color: gridColor } },
    },
    series: [
      {
        name: 'Pareto',
        type: 'line',
        data: paretoLine,
        showSymbol: false,
        lineStyle: { color: '#22D3EE', width: 2, type: 'dashed' },
      },
      { name: 'Runnable', type: 'scatter', data: runnableData },
      { name: 'Insufficient', type: 'scatter', data: oomData },
    ],
  };

  const ref = useEChart(option, (params) => {
    const pt = (params.data as { point?: LandscapePoint } | undefined)?.point;
    if (pt) onSelectConfig(pt);
  });

  return <div ref={ref} className="h-full min-h-[210px] w-full" />;
}

export function CompareMetricsChart({
  results,
  locale,
  theme,
}: {
  results: WorkloadSimulationResult[];
  locale: Locale;
  theme: 'dark' | 'light';
}) {
  const textColor = theme === 'dark' ? '#CBD5E1' : '#334155';
  const gridColor = theme === 'dark' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.1)';

  const labels = results.map((r) => `${r.soc.shortName} ${r.config.memoryGiB}G`);
  const option: echarts.EChartsCoreOption = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: theme === 'dark' ? '#0F172A' : '#FFFFFF',
      textStyle: { color: textColor, fontSize: 12 },
    },
    legend: { bottom: 0, textStyle: { color: textColor, fontSize: 12 } },
    grid: { left: 16, right: 16, top: 20, bottom: 42, containLabel: true },
    xAxis: { type: 'category', data: labels, axisLabel: { color: textColor, fontSize: 12 } },
    yAxis: {
      type: 'value',
      axisLabel: { color: textColor, fontSize: 12 },
      splitLine: { lineStyle: { color: gridColor } },
    },
    series: [
      {
        name: locale === 'ja' ? '性能指数' : 'Perf Index',
        type: 'bar',
        data: results.map((r) => Math.round(r.normalizedPerformanceScore ?? 0)),
        itemStyle: { color: '#3B82F6', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: locale === 'ja' ? '空きメモリ (GiB)' : 'Free RAM (GiB)',
        type: 'bar',
        data: results.map((r) => Number(Math.max(0, r.memory.freeMemoryGiB).toFixed(1))),
        itemStyle: { color: '#10B981', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: locale === 'ja' ? '帯域幅 (×10 GB/s)' : 'Bandwidth (×10 GB/s)',
        type: 'bar',
        data: results.map((r) => Math.round(r.soc.memoryBandwidthGBs / 10)),
        itemStyle: { color: '#8B5CF6', borderRadius: [4, 4, 0, 0] },
      },
    ],
  };

  const ref = useEChart(option);
  return <div ref={ref} className="h-64 w-full" />;
}
