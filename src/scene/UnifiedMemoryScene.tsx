import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { Locale, WorkloadSimulationResult } from '@/types';
import type { TelemetrySnapshot } from '@/sim';
import { SceneLabel } from './SceneLabel';

interface Props {
  simulation: WorkloadSimulationResult;
  liveSnapshot?: TelemetrySnapshot | null;
  reducedMotion: boolean;
  theme: 'dark' | 'light';
  locale: Locale;
}

interface MemorySlab {
  id: string;
  label: string;
  sublabel: string;
  giB: number;
  color: string;
  opacity?: number;
  emissive?: boolean;
}

function AnimatedSlab({
  slab,
  targetY,
  targetHeight,
  width,
  depth,
  reducedMotion,
  showLabel,
}: {
  slab: MemorySlab;
  targetY: number;
  targetHeight: number;
  width: number;
  depth: number;
  reducedMotion: boolean;
  showLabel: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const currentY = useRef(targetY);
  const currentH = useRef(Math.max(0.02, targetHeight));

  useFrame((_, delta) => {
    const speed = reducedMotion ? 1 : Math.min(1, delta * 7);
    currentY.current = THREE.MathUtils.lerp(currentY.current, targetY, speed);
    currentH.current = THREE.MathUtils.lerp(currentH.current, Math.max(0.02, targetHeight), speed);
    if (meshRef.current) {
      meshRef.current.position.y = currentY.current;
      meshRef.current.scale.y = currentH.current;
    }
  });

  return (
    <group>
      <mesh ref={meshRef} position={[0, targetY, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, 1, depth]} />
        <meshPhysicalMaterial
          color={slab.color}
          emissive={slab.emissive ? slab.color : '#000000'}
          emissiveIntensity={slab.emissive ? 0.35 : 0}
          metalness={0.25}
          roughness={0.22}
          transparent
          opacity={slab.opacity ?? 0.9}
          clearcoat={0.4}
        />
      </mesh>
      {showLabel && targetHeight > 0.16 && (
        <SceneLabel position={[width * 0.92, targetY, 0]} center>
          <div className="pointer-events-none whitespace-nowrap rounded border border-white/15 bg-zinc-950/90 px-2 py-0.5 font-mono text-xs text-zinc-100 shadow-lg backdrop-blur">
            <span
              className="mr-1.5 inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: slab.color }}
            />
            {slab.label}: <span className="font-semibold">{slab.giB.toFixed(1)} GiB</span>
          </div>
        </SceneLabel>
      )}
    </group>
  );
}

export function UnifiedMemoryScene({
  simulation,
  liveSnapshot = null,
  reducedMotion,
  theme,
  locale,
}: Props) {
  const { memory, models, mode } = simulation;
  const CHAMBER_HEIGHT = 2.6;
  const CHAMBER_W = 1.65;
  const CHAMBER_D = 1.65;
  const physGiB = Math.max(1, memory.physicalMemoryGiB);

  const liveWeightsGiB = liveSnapshot ? liveSnapshot.memoryBreakdown.modelWeightsGiB : memory.modelWeightsGiB;
  const liveKvGiB = liveSnapshot ? liveSnapshot.memoryBreakdown.kvCacheGiB : memory.kvCacheGiB;
  const liveActGiB = liveSnapshot
    ? liveSnapshot.memoryBreakdown.activationsGiB + liveSnapshot.memoryBreakdown.intermediateTensorsGiB
    : memory.activationsGiB + memory.intermediateTensorsGiB;
  const liveRuntimeGiB = liveSnapshot
    ? liveSnapshot.memoryBreakdown.runtimeOverheadGiB + liveSnapshot.memoryBreakdown.metalBuffersGiB
    : memory.runtimeOverheadGiB + memory.metalBuffersGiB;
  const liveShortfallGiB = liveSnapshot ? liveSnapshot.memoryBreakdown.shortfallGiB : memory.shortfallGiB;
  const liveSwapGiB = liveSnapshot ? liveSnapshot.swapUsageGiB : 0;

  const { slabs, gpuLimitY, overflowHeight, usedTotalGiB } = useMemo(() => {
    const list: MemorySlab[] = [];

    // 1. OS + Resident Apps + Safety Margin
    list.push({
      id: 'os-apps',
      label: locale === 'ja' ? 'macOS + 常駐アプリ' : 'macOS + Apps',
      sublabel: 'System',
      giB: memory.osMemoryGiB + memory.residentAppsGiB,
      color: '#475569',
      opacity: 0.88,
    });

    if (memory.safetyMarginGiB > 0.05) {
      list.push({
        id: 'safety',
        label: locale === 'ja' ? '安全マージン' : 'Safety Margin',
        sublabel: 'Reserve',
        giB: memory.safetyMarginGiB,
        color: '#334155',
        opacity: 0.75,
      });
    }

    // 2. Runtime & Metal Buffers
    if (liveRuntimeGiB > 0.05) {
      list.push({
        id: 'runtime-metal',
        label: locale === 'ja' ? 'ランタイム + Metal' : 'Runtime + Metal',
        sublabel: 'Overhead',
        giB: liveRuntimeGiB,
        color: '#0284C7',
        opacity: 0.82,
      });
    }

    // 3. Per-model weights (scaled accurately to match live load progress!)
    const rawWeightSum = models.reduce((s, m) => s + m.memory.modelWeightsGiB, 0);
    const weightRatio = rawWeightSum > 0 ? liveWeightsGiB / rawWeightSum : 0;

    if (mode === 'sequential' && models.length > 0 && liveWeightsGiB > 0.05) {
      const peakModel = models.reduce((best, cur) =>
        cur.memory.totalModelGiB > best.memory.totalModelGiB ? cur : best,
      );
      list.push({
        id: `model-${peakModel.instanceId}`,
        label: `${peakModel.modelName.slice(0, 20)} (${locale === 'ja' ? 'ウェイト' : 'Weights'})`,
        sublabel: 'Peak Sequential',
        giB: liveWeightsGiB,
        color: peakModel.color,
        emissive: true,
      });
    } else {
      for (const m of models) {
        const contribution = m.memory.modelWeightsGiB * weightRatio;
        if (contribution < 0.05) continue;
        list.push({
          id: `model-${m.instanceId}`,
          label: m.modelName.slice(0, 22),
          sublabel: 'Weights',
          giB: contribution,
          color: m.color,
          emissive: true,
        });
      }
    }

    // 4. KV Cache & Activations
    if (liveKvGiB > 0.05) {
      list.push({
        id: 'kv-cache',
        label: locale === 'ja' ? 'KVキャッシュ' : 'KV Cache',
        sublabel: 'Context',
        giB: liveKvGiB,
        color: '#22D3EE',
        emissive: true,
      });
    }
    if (liveActGiB > 0.05) {
      list.push({
        id: 'activations',
        label: locale === 'ja' ? 'アクティベーション/テンソル' : 'Activations / Tensors',
        sublabel: 'Scratch',
        giB: liveActGiB,
        color: '#A78BFA',
        emissive: true,
      });
    }
    if (liveSwapGiB > 0.1) {
      list.push({
        id: 'ssd-swap',
        label: locale === 'ja' ? 'SSDスワップ退避' : 'SSD Swap Spill',
        sublabel: 'Swap',
        giB: liveSwapGiB,
        color: '#F59E0B',
        emissive: true,
      });
    }

    const totalUsed = list.reduce((s, x) => s + x.giB, 0);
    const gpuLimitRatio = Math.min(1, memory.gpuWorkingSetLimitGiB / physGiB);
    const overflowGiB = Math.max(0, liveShortfallGiB, totalUsed - physGiB);

    return {
      slabs: list,
      gpuLimitY: -CHAMBER_HEIGHT / 2 + gpuLimitRatio * CHAMBER_HEIGHT,
      overflowHeight: Math.min(1.1, (overflowGiB / physGiB) * CHAMBER_HEIGHT),
      usedTotalGiB: totalUsed,
    };
  }, [memory, models, mode, physGiB, locale, liveWeightsGiB, liveKvGiB, liveActGiB, liveRuntimeGiB, liveShortfallGiB, liveSwapGiB]);

  // Compute stacked Y centers (capped inside physical chamber; overflow rendered on top!)
  const placedSlabs = useMemo(() => {
    let cursor = -CHAMBER_HEIGHT / 2;
    const scaleFactor = usedTotalGiB > physGiB ? physGiB / usedTotalGiB : 1;
    return slabs.map((slab) => {
      const h = (slab.giB * scaleFactor / physGiB) * CHAMBER_HEIGHT;
      const centerY = cursor + h / 2;
      cursor += h + 0.012;
      return { slab, centerY, height: Math.max(0.02, h - 0.01) };
    });
  }, [slabs, physGiB, usedTotalGiB]);

  return (
    <>
      <OrbitControls
        enablePan={false}
        minDistance={2.8}
        maxDistance={7.5}
        autoRotate={!reducedMotion}
        autoRotateSpeed={0.35}
      />

      <group position={[-0.25, 0, 0]}>
        {/* Outer Physical Unified Memory Glass Chamber */}
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[CHAMBER_W + 0.14, CHAMBER_HEIGHT + 0.06, CHAMBER_D + 0.14]} />
          <meshPhysicalMaterial
            color={theme === 'dark' ? '#94A3B8' : '#475569'}
            transparent
            opacity={0.09}
            roughness={0.1}
            metalness={0.2}
            depthWrite={false}
          />
        </mesh>

        {/* Precision Edge Frame */}
        <lineSegments>
          <edgesGeometry args={[new THREE.BoxGeometry(CHAMBER_W + 0.14, CHAMBER_HEIGHT + 0.06, CHAMBER_D + 0.14)]} />
          <lineBasicMaterial color={theme === 'dark' ? '#475569' : '#64748B'} transparent opacity={0.55} />
        </lineSegments>

        {/* Physical Capacity Top Label */}
        <SceneLabel position={[-CHAMBER_W * 0.96, CHAMBER_HEIGHT / 2 + 0.04, 0]} center>
          <div className="pointer-events-none whitespace-nowrap rounded border border-zinc-500/45 bg-zinc-950/92 px-2 py-0.5 font-mono text-xs text-zinc-200">
            {locale === 'ja' ? '物理メモリ上限' : 'Physical RAM'}: {physGiB} GiB
          </div>
        </SceneLabel>

        {/* Metal GPU Recommended Working Set Limit Plane */}
        <group position={[0, gpuLimitY, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[CHAMBER_W + 0.34, CHAMBER_D + 0.34]} />
            <meshBasicMaterial
              color={memory.gpuHeadroomGiB < 0 ? '#EF4444' : '#38BDF8'}
              transparent
              opacity={0.16}
              side={THREE.DoubleSide}
            />
          </mesh>
          <SceneLabel position={[-CHAMBER_W * 0.98, 0, 0]} center>
            <div
              className={`pointer-events-none whitespace-nowrap rounded border px-2 py-0.5 font-mono text-xs shadow ${
                memory.gpuHeadroomGiB < 0
                  ? 'border-rose-500/60 bg-rose-950/92 text-rose-200'
                  : 'border-sky-400/50 bg-zinc-950/92 text-sky-300'
              }`}
            >
              Metal GPU: {memory.gpuWorkingSetLimitGiB.toFixed(1)} GiB
            </div>
          </SceneLabel>
        </group>

        {/* Animated Memory Slabs */}
        {placedSlabs.map(({ slab, centerY, height }) => (
          <AnimatedSlab
            key={slab.id}
            slab={slab}
            targetY={centerY}
            targetHeight={height}
            width={CHAMBER_W - 0.06}
            depth={CHAMBER_D - 0.06}
            reducedMotion={reducedMotion}
            showLabel
          />
        ))}

        {/* Overflow / Shortfall Crimson Volume */}
        {liveShortfallGiB > 0 && (
          <group position={[0, CHAMBER_HEIGHT / 2 + Math.max(0.28, overflowHeight) / 2 + 0.08, 0]}>
            <mesh>
              <boxGeometry args={[CHAMBER_W, Math.max(0.28, overflowHeight), CHAMBER_D]} />
              <meshStandardMaterial
                color="#EF4444"
                emissive="#DC2626"
                emissiveIntensity={0.8}
                transparent
                opacity={0.68}
              />
            </mesh>
            <SceneLabel position={[0, Math.max(0.28, overflowHeight) / 2 + 0.2, 0]} center>
              <div className="pointer-events-none whitespace-nowrap rounded-md border border-rose-400 bg-rose-950/95 px-2.5 py-0.5 font-mono text-xs font-bold text-rose-100 shadow-xl">
                {locale === 'ja' ? 'メモリ不足' : 'SHORTFALL'} +{liveShortfallGiB.toFixed(1)} GiB
              </div>
            </SceneLabel>
          </group>
        )}
      </group>

      <ContactShadows
        position={[0, -CHAMBER_HEIGHT / 2 - 0.12, 0]}
        opacity={theme === 'dark' ? 0.5 : 0.25}
        scale={7}
        blur={2.5}
      />
    </>
  );
}
