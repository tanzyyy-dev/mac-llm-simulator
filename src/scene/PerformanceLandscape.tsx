import { useMemo, useState } from 'react';
import { Line, OrbitControls } from '@react-three/drei';
import type { Currency, LandscapePoint, Locale } from '@/types';
import { formatPrice } from '@/utils/formatters';
import { isRunnableStatus } from '@/engine';
import { SceneLabel } from './SceneLabel';

interface Props {
  landscape: LandscapePoint[];
  selectedConfigId: string;
  onSelectConfig: (point: LandscapePoint) => void;
  currency: Currency;
  locale: Locale;
  theme: 'dark' | 'light';
  reducedMotion: boolean;
  metricScopeModelId: string | 'overall';
}

export function PerformanceLandscape({
  landscape,
  selectedConfigId,
  onSelectConfig,
  currency,
  locale,
  theme,
  reducedMotion,
  metricScopeModelId,
}: Props) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const { plotted, paretoCurve } = useMemo(() => {
    if (landscape.length === 0) return { plotted: [], paretoCurve: [] as Array<[number, number, number]> };

    const getPerf = (p: LandscapePoint): number => {
      if (metricScopeModelId === 'overall') {
        return p.performanceValue ?? 0;
      }
      const m = p.simulation.models.find((x) => x.instanceId === metricScopeModelId);
      if (!m || !m.performance.primaryMetricValue) return 0;
      // For duration/RTF metrics where lower is faster, invert to "speed" so higher Y is always better!
      const unit = m.performance.primaryMetricUnit;
      const mid = m.performance.primaryMetricValue.mid;
      if (unit === 's' || unit === 's/img' || unit === '× RT') {
        return 100 / Math.max(0.05, mid);
      }
      return mid;
    };

    const prices = landscape.map((p) => p.priceUsd);
    const perfs = landscape.map(getPerf);
    const heads = landscape.map((p) => Math.max(-16, Math.min(256, p.headroomGiB)));

    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices, minPrice + 1);
    const maxPerf = Math.max(...perfs, 1);
    const minHead = Math.min(...heads, -10);
    const maxHead = Math.max(...heads, 32);

    const span = 2.6;
    const pts = landscape.map((p, idx) => {
      const perf = perfs[idx]!;
      const head = heads[idx]!;
      const x = ((p.priceUsd - minPrice) / Math.max(1, maxPrice - minPrice) - 0.5) * span;
      const y = (perf / maxPerf - 0.5) * span * 0.85;
      const z = ((head - minHead) / Math.max(1, maxHead - minHead) - 0.5) * span;
      return { point: p, pos: [x, y, z] as [number, number, number], perf };
    });

    const paretoPts = pts
      .filter((x) => x.point.isParetoOptimal && isRunnableStatus(x.point.simulation.overallStatus))
      .sort((a, b) => a.point.priceUsd - b.point.priceUsd)
      .map((x) => x.pos);

    return { plotted: pts, paretoCurve: paretoPts };
  }, [landscape, metricScopeModelId]);

  const axisColor = theme === 'dark' ? '#475569' : '#94A3B8';
  const span = 1.4;

  return (
    <>
      <OrbitControls
        enablePan={false}
        minDistance={3.2}
        maxDistance={9}
        autoRotate={!reducedMotion && hoveredId === null}
        autoRotateSpeed={0.28}
      />

      <group position={[0, -0.05, 0]}>
        {/* 3D Coordinate Axes */}
        <Line points={[[-span, -span * 0.85, -span], [span, -span * 0.85, -span]]} color={axisColor} lineWidth={1.2} />
        <Line points={[[-span, -span * 0.85, -span], [-span, span * 0.85, -span]]} color={axisColor} lineWidth={1.2} />
        <Line points={[[-span, -span * 0.85, -span], [-span, -span * 0.85, span]]} color={axisColor} lineWidth={1.2} />

        {/* Axis Labels */}
        <SceneLabel position={[span + 0.15, -span * 0.85, -span]} center>
          <div className="pointer-events-none whitespace-nowrap font-mono text-xs text-zinc-400">
            {locale === 'ja' ? '価格 (X) →' : 'Price (X) →'}
          </div>
        </SceneLabel>
        <SceneLabel position={[-span, span * 0.95, -span]} center>
          <div className="pointer-events-none whitespace-nowrap font-mono text-xs text-cyan-400">
            {locale === 'ja' ? '↑ 推定性能 (Y)' : '↑ Perf (Y)'}
          </div>
        </SceneLabel>
        <SceneLabel position={[-span, -span * 0.85, span + 0.18]} center>
          <div className="pointer-events-none whitespace-nowrap font-mono text-xs text-violet-400">
            {locale === 'ja' ? 'メモリ余力 (Z) ↗' : 'Headroom (Z) ↗'}
          </div>
        </SceneLabel>

        {/* Pareto Frontier Connecting Line */}
        {paretoCurve.length >= 2 && (
          <Line
            points={paretoCurve}
            color="#22D3EE"
            lineWidth={2}
            transparent
            opacity={0.7}
          />
        )}

        {/* Configuration Nodes */}
        {plotted.map(({ point, pos }) => {
          const isSelected = point.config.id === selectedConfigId;
          const isHovered = point.config.id === hoveredId;
          const runnable = isRunnableStatus(point.simulation.overallStatus);
          const color = isSelected
            ? '#3B82F6'
            : !runnable
              ? '#64748B'
              : point.isParetoOptimal
                ? '#06B6D4'
                : '#8B5CF6';
          const radius = isSelected ? 0.11 : isHovered ? 0.095 : point.isParetoOptimal ? 0.075 : 0.055;

          return (
            <group key={point.config.id} position={pos}>
              <mesh
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectConfig(point);
                }}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  setHoveredId(point.config.id);
                  document.body.style.cursor = 'pointer';
                }}
                onPointerOut={() => {
                  setHoveredId(null);
                  document.body.style.cursor = 'auto';
                }}
              >
                <sphereGeometry args={[radius, 18, 18]} />
                <meshStandardMaterial
                  color={color}
                  emissive={color}
                  emissiveIntensity={isSelected ? 1.3 : point.isParetoOptimal ? 0.75 : 0.25}
                  transparent
                  opacity={runnable || isSelected ? 0.96 : 0.35}
                />
              </mesh>

              {(isSelected || isHovered) && (
                <SceneLabel position={[0, 0.28, 0]} center>
                  <div className="pointer-events-none w-56 rounded-lg border border-white/15 bg-zinc-950/94 p-2.5 font-mono text-xs text-zinc-100 shadow-2xl backdrop-blur">
                    <div className="truncate font-semibold text-white">
                      {locale === 'ja' ? point.config.labelJa : point.config.label}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-zinc-300">
                      <span>{formatPrice(point.priceUsd, point.priceJpy, currency, locale)}</span>
                      <span className={point.headroomGiB >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                        {point.headroomGiB >= 0 ? `+${point.headroomGiB.toFixed(1)}` : point.headroomGiB.toFixed(1)} GiB
                      </span>
                    </div>
                    {point.isParetoOptimal && (
                      <div className="mt-1 inline-block rounded bg-cyan-500/20 px-1.5 py-0.5 text-xs text-cyan-300">
                        ★ Pareto Optimal
                      </div>
                    )}
                  </div>
                </SceneLabel>
              )}
            </group>
          );
        })}
      </group>
    </>
  );
}
