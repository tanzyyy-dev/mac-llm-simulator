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

interface DataPulseProps {
  start: [number, number, number];
  end: [number, number, number];
  color: string;
  speed: number;
  offset: number;
  reducedMotion: boolean;
}

function DataPulse({ start, end, color, speed, offset, reducedMotion }: DataPulseProps) {
  const ref = useRef<THREE.Mesh>(null);
  const startVec = useMemo(() => new THREE.Vector3(...start), [start]);
  const endVec = useMemo(() => new THREE.Vector3(...end), [end]);

  useFrame((state) => {
    if (!ref.current) return;
    const t = reducedMotion
      ? (offset % 1)
      : (state.clock.elapsedTime * speed + offset) % 1;
    ref.current.position.lerpVectors(startVec, endVec, t);
    ref.current.position.y += Math.sin(t * Math.PI) * 0.22;
  });

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.055, 12, 12]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.6} />
    </mesh>
  );
}

export function InferenceFlowScene({
  simulation,
  liveSnapshot = null,
  reducedMotion,
  theme,
  locale,
}: Props) {
  const { soc, memory, models, mode } = simulation;
  const activeBw = liveSnapshot ? liveSnapshot.memoryBandwidthUsageGBs : soc.memoryBandwidthGBs * 0.72;
  const bwSpeed = Math.min(1.8, Math.max(0.18, activeBw / 380));
  const memAlloc = liveSnapshot ? liveSnapshot.memoryUsageGiB : memory.totalAllocatedGiB;
  const memFillRatio = Math.min(1, memAlloc / Math.max(1, memory.physicalMemoryGiB));
  const ssdHot =
    liveSnapshot
      ? liveSnapshot.phase === 'model_load' || liveSnapshot.swapUsageGiB > 0.2
      : mode === 'sequential' || mode === 'pipeline';
  const gpuGridCount = Math.min(20, Math.max(4, Math.round(soc.gpuCores / 4)));

  const activeModelColors = useMemo(() => {
    if (models.length === 0) return ['#3B82F6'];
    return models.slice(0, 5).map((m) => m.color);
  }, [models]);

  return (
    <>
      <OrbitControls
        enablePan={false}
        minDistance={3.2}
        maxDistance={8.5}
        maxPolarAngle={Math.PI / 2 - 0.08}
      />

      <group position={[0, -0.1, 0]}>
        {/* Base Reference Plane */}
        <gridHelper
          args={[7.5, 18, theme === 'dark' ? '#1E293B' : '#CBD5E1', theme === 'dark' ? '#0F172A' : '#E2E8F0']}
          position={[0, -0.65, 0]}
        />

        {/* NODE 1: NVMe SSD Storage */}
        <group position={[-2.2, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.9, 0.42, 1.15]} />
            <meshPhysicalMaterial color="#1E293B" metalness={0.75} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.24, 0]}>
            <boxGeometry args={[0.72, 0.06, 0.92]} />
            <meshStandardMaterial color="#334155" emissive="#64748B" emissiveIntensity={0.3} />
          </mesh>
          <SceneLabel position={[0, 0.72, 0]} center>
            <div className="pointer-events-none whitespace-nowrap rounded border border-zinc-600/50 bg-zinc-950/92 px-2 py-0.5 text-center font-mono text-xs text-zinc-200">
              <div className="font-semibold">NVMe SSD</div>
              <div className="text-zinc-400">
                {memory.storageRequiredGB.toFixed(1)} / {simulation.config.storageGB} GB
              </div>
            </div>
          </SceneLabel>
        </group>

        {/* NODE 2: Unified Memory Pool */}
        <group position={[0, 0.1, 0]}>
          <mesh>
            <boxGeometry args={[1.2, 1.3, 1.2]} />
            <meshPhysicalMaterial
              color="#38BDF8"
              transparent
              opacity={0.14}
              roughness={0.12}
              metalness={0.1}
            />
          </mesh>
          {/* Dynamic fill inside UMA */}
          <mesh position={[0, -0.6 + memFillRatio * 0.6, 0]}>
            <boxGeometry args={[1.06, Math.max(0.08, memFillRatio * 1.18), 1.06]} />
            <meshStandardMaterial
              color={memory.shortfallGiB > 0 ? '#EF4444' : '#2563EB'}
              emissive={memory.shortfallGiB > 0 ? '#DC2626' : '#06B6D4'}
              emissiveIntensity={0.45}
              transparent
              opacity={0.78}
            />
          </mesh>
          <SceneLabel position={[0, 1.02, 0]} center>
            <div className="pointer-events-none whitespace-nowrap rounded border border-cyan-400/50 bg-zinc-950/92 px-2 py-0.5 text-center font-mono text-xs text-cyan-100">
              <div className="font-semibold">
                {locale === 'ja' ? 'ユニファイドメモリ' : 'Unified Memory'}
              </div>
              <div className="text-cyan-300">
                {memAlloc.toFixed(1)} / {memory.physicalMemoryGiB} GiB
              </div>
            </div>
          </SceneLabel>
        </group>

        {/* NODE 3: Apple Silicon SoC (GPU + CPU + Neural Accelerators) */}
        <group position={[2.25, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.25, 0.28, 1.25]} />
            <meshPhysicalMaterial color="#18181B" metalness={0.85} roughness={0.22} />
          </mesh>
          {/* GPU Core Tile Matrix */}
          {Array.from({ length: gpuGridCount }).map((_, i) => {
            const cols = 4;
            const row = Math.floor(i / cols);
            const col = i % cols;
            const x = (col - 1.5) * 0.22;
            const z = (row - Math.floor(gpuGridCount / cols) / 2) * 0.2;
            const color = activeModelColors[i % activeModelColors.length]!;
            return (
              <mesh key={i} position={[x, 0.17, z]}>
                <boxGeometry args={[0.16, 0.06, 0.15]} />
                <meshStandardMaterial
                  color={color}
                  emissive={color}
                  emissiveIntensity={0.65}
                  metalness={0.6}
                  roughness={0.2}
                />
              </mesh>
            );
          })}
          <SceneLabel position={[0, 0.72, 0]} center>
            <div className="pointer-events-none whitespace-nowrap rounded border border-blue-400/50 bg-zinc-950/92 px-2 py-0.5 text-center font-mono text-xs text-blue-100">
              <div className="font-semibold">{soc.shortName}</div>
              <div className="text-blue-300">
                {soc.gpuCores}c GPU · {soc.memoryBandwidthGBs} GB/s
              </div>
            </div>
          </SceneLabel>
        </group>

        {/* Conduit Tracks: SSD -> UMA */}
        <mesh position={[-1.1, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.025, 0.025, 1.35, 12]} />
          <meshStandardMaterial color="#475569" transparent opacity={0.55} />
        </mesh>

        {/* Conduit Tracks: UMA <-> SoC (Multi-lane wide bus) */}
        {[-0.22, 0, 0.22].map((zOff, idx) => (
          <mesh key={idx} position={[1.12, 0, zOff]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.024, 0.024, 1.35, 12]} />
            <meshStandardMaterial
              color="#06B6D4"
              emissive="#06B6D4"
              emissiveIntensity={0.4}
              transparent
              opacity={0.65}
            />
          </mesh>
        ))}

        {/* SSD -> UMA Weight Streaming Pulses (heavier during model_load / swap) */}
        {[0, 0.5].map((off, idx) => (
          <DataPulse
            key={`ssd-${idx}`}
            start={[-1.72, 0, 0]}
            end={[-0.52, 0, 0]}
            color={ssdHot ? '#F59E0B' : '#64748B'}
            speed={ssdHot ? 0.78 : 0.16}
            offset={off}
            reducedMotion={reducedMotion}
          />
        ))}

        {/* UMA <-> SoC Bandwidth Streams (Reflects Operational Mode!) */}
        {activeModelColors.map((col, idx) => {
          const zLane =
            mode === 'concurrent'
              ? ((idx - (activeModelColors.length - 1) / 2) * 0.22)
              : 0;
          const phaseOffset = mode === 'pipeline' || mode === 'sequential' ? idx / Math.max(1, activeModelColors.length) : idx * 0.23;
          return (
            <group key={`lane-${idx}`}>
              <DataPulse
                start={[0.56, 0.05, zLane]}
                end={[1.7, 0.05, zLane]}
                color={col}
                speed={mode === 'concurrent' ? bwSpeed * 0.65 : bwSpeed}
                offset={phaseOffset}
                reducedMotion={reducedMotion}
              />
              <DataPulse
                start={[1.7, -0.05, zLane]}
                end={[0.56, -0.05, zLane]}
                color={col}
                speed={mode === 'concurrent' ? bwSpeed * 0.65 : bwSpeed}
                offset={(phaseOffset + 0.5) % 1}
                reducedMotion={reducedMotion}
              />
            </group>
          );
        })}

        {/* Pipeline Stage Indicators along front edge */}
        {models.length > 0 && (
          <SceneLabel position={[0, -0.78, 1.3]} center>
            <div className="pointer-events-none flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-zinc-950/92 px-2.5 py-1 font-mono text-xs text-zinc-200 shadow-lg backdrop-blur">
              <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-blue-300 uppercase">
                {mode}
              </span>
              {models.slice(0, 4).map((m, idx) => (
                <span key={m.instanceId} className="flex items-center gap-1">
                  {idx > 0 && <span className="text-zinc-500">{mode === 'concurrent' ? '+' : '→'}</span>}
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.color }} />
                  <span>{m.modelName.split(' ')[0]}</span>
                </span>
              ))}
            </div>
          </SceneLabel>
        )}
      </group>

      <ContactShadows
        position={[0, -0.64, 0]}
        opacity={theme === 'dark' ? 0.45 : 0.2}
        scale={8}
        blur={2.4}
      />
    </>
  );
}
