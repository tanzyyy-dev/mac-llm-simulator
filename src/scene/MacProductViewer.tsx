import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { CompatibilityStatus } from '@/schemas';
import type { Locale, WorkloadSimulationResult } from '@/types';
import type { TelemetrySnapshot } from '@/sim';
import { SceneLabel } from './SceneLabel';
import { tempToThermalColor } from './thermalColors';

export type HardwareViewMode = 'product' | 'xray' | 'thermal' | 'airflow';

interface Props {
  simulation: WorkloadSimulationResult;
  exploded: boolean;
  hardwareViewMode?: HardwareViewMode;
  liveSnapshot?: TelemetrySnapshot | null;
  reducedMotion: boolean;
  theme: 'dark' | 'light';
  locale: Locale;
}

const STATUS_ACCENT: Record<CompatibilityStatus, string> = {
  comfortable: '#10B981',
  runnable: '#0EA5E9',
  tight: '#F59E0B',
  constrained: '#F97316',
  insufficient_memory: '#EF4444',
  unsupported: '#64748B',
  unverified: '#8B5CF6',
};

function UsbCPort({
  position,
  rotation = [0, 0, 0],
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <group position={position} rotation={rotation}>
      <RoundedBox args={[0.09, 0.03, 0.016]} radius={0.006} smoothness={3}>
        <meshStandardMaterial color="#14161C" metalness={0.5} roughness={0.4} />
      </RoundedBox>
      <mesh position={[0, 0, 0.004]}>
        <boxGeometry args={[0.056, 0.008, 0.01]} />
        <meshStandardMaterial color="#52525B" metalness={0.85} roughness={0.25} />
      </mesh>
    </group>
  );
}

function KeyboardArray({ width, depth, y }: { width: number; depth: number; y: number }) {
  const keys = useMemo(() => {
    const arr: Array<[number, number, number]> = [];
    const rows = 5;
    const cols = 13;
    const stepX = (width - 0.14) / cols;
    const stepZ = (depth - 0.1) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === rows - 1 && c >= 4 && c <= 8) continue;
        arr.push([
          -width / 2 + 0.07 + stepX * (c + 0.5),
          y,
          -depth / 2 + 0.05 + stepZ * (r + 0.5),
        ]);
      }
    }
    return {
      arr,
      keyW: stepX * 0.82,
      keyD: stepZ * 0.78,
      spaceZ: -depth / 2 + 0.05 + stepZ * (rows - 0.5),
      spaceW: stepX * 4.8,
    };
  }, [width, depth, y]);

  return (
    <group>
      {keys.arr.map((pos, i) => (
        <mesh key={i} position={pos}>
          <boxGeometry args={[keys.keyW, 0.008, keys.keyD]} />
          <meshStandardMaterial color="#181A20" roughness={0.55} metalness={0.18} />
        </mesh>
      ))}
      <mesh position={[0, y, keys.spaceZ]}>
        <boxGeometry args={[keys.spaceW, 0.008, keys.keyD]} />
        <meshStandardMaterial color="#181A20" roughness={0.55} metalness={0.18} />
      </mesh>
    </group>
  );
}

/** Directional conceptual airflow streamlines responding to live fan RPM (or passive convection) */
function AirflowStreamlines({
  hasFan,
  fanDutyPct,
  tempC,
  reducedMotion,
}: {
  hasFan: boolean;
  fanDutyPct: number;
  tempC: number;
  reducedMotion: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);
  const exhaustColor = tempToThermalColor(tempC);

  const streams = useMemo(() => {
    const arr: Array<{ x: number; phase: number; isIntake: boolean }> = [];
    for (let i = 0; i < 8; i++) {
      arr.push({ x: (i - 3.5) * 0.24, phase: i * 0.14, isIntake: i % 2 === 0 });
    }
    return arr;
  }, []);

  useFrame((state) => {
    if (reducedMotion) return;
    const speed = hasFan ? 0.35 + (fanDutyPct / 100) * 1.9 : 0.22;
    streams.forEach((s, idx) => {
      const m = pulseRefs.current[idx];
      if (!m) return;
      const p = (state.clock.elapsedTime * speed + s.phase) % 1;
      if (!hasFan) {
        // Fanless MacBook Air: gentle vertical passive heat convection rising from chassis
        m.position.set(s.x, 0.18 + p * 0.95, 0.15 * Math.sin(p * Math.PI * 2));
        m.scale.setScalar(0.75 + Math.sin(p * Math.PI) * 0.5);
      } else if (s.isIntake) {
        // Cool air entering from sides/base toward center
        m.position.set(s.x * (1.35 - p * 0.8), 0.1 + p * 0.28, 1.15 - p * 1.0);
        m.scale.setScalar(0.85);
      } else {
        // Warm air exhausting through rear louvers
        m.position.set(s.x * 0.7, 0.36 + p * 0.32, -0.15 - p * 1.25);
        m.scale.setScalar(0.85 + p * 0.45);
      }
    });
  });

  return (
    <group ref={groupRef}>
      {streams.map((s, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            pulseRefs.current[idx] = el;
          }}
        >
          <sphereGeometry args={[hasFan ? 0.045 : 0.036, 10, 10]} />
          <meshStandardMaterial
            color={!hasFan ? exhaustColor : s.isIntake ? '#38BDF8' : exhaustColor}
            emissive={!hasFan ? exhaustColor : s.isIntake ? '#0EA5E9' : exhaustColor}
            emissiveIntensity={1.4}
            transparent
            opacity={hasFan && fanDutyPct < 3 ? 0.25 : 0.88}
          />
        </mesh>
      ))}
    </group>
  );
}

function SchematicInternals({
  simulation,
  viewMode,
  liveSnapshot,
  reducedMotion,
  locale,
  scale = 1,
}: {
  simulation: WorkloadSimulationResult;
  viewMode: HardwareViewMode | 'exploded';
  liveSnapshot?: TelemetrySnapshot | null;
  reducedMotion: boolean;
  locale: Locale;
  scale?: number;
}) {
  const fanLeftRef = useRef<THREE.Group>(null);
  const fanRightRef = useRef<THREE.Group>(null);
  const socGlowRef = useRef<THREE.MeshStandardMaterial>(null);

  const isUltra = simulation.soc.tier === 'ultra';
  const isMax = simulation.soc.tier === 'max';
  const hasFan = simulation.macFamily.hasFan;
  const dualFan =
    simulation.macFamily.cooling === 'dual-fan' ||
    simulation.macFamily.cooling === 'workstation-active';

  const dieTemp = liveSnapshot?.temperatureC ?? 42;
  const gpuUtil = liveSnapshot?.gpuUtilization ?? 40;
  const fanDuty = liveSnapshot?.fanDutyPct ?? (hasFan ? 30 : 0);
  const fanRpm = liveSnapshot?.fanRpm ?? (hasFan ? 1600 : 0);
  const accentColor =
    viewMode === 'thermal'
      ? tempToThermalColor(dieTemp)
      : STATUS_ACCENT[liveSnapshot?.status ?? simulation.overallStatus];

  const dramStacks = useMemo(() => {
    const count = isUltra ? 8 : isMax ? 4 : simulation.soc.tier === 'pro' ? 3 : 2;
    const positions: Array<[number, number, number]> = [];
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2) - (Math.ceil(count / 2) - 1) / 2;
      positions.push([side * (isUltra ? 0.42 : 0.3), 0.046, row * 0.145]);
    }
    return positions;
  }, [isUltra, isMax, simulation.soc.tier]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    // Fan rotation speed strictly driven by live fan RPM (0 when fanless or idle 0 RPM!)
    const spinRadPerSec = hasFan ? (fanRpm / 1000) * 5.2 : 0;
    if (fanLeftRef.current) fanLeftRef.current.rotation.y += delta * spinRadPerSec;
    if (fanRightRef.current) fanRightRef.current.rotation.y -= delta * spinRadPerSec;
    if (socGlowRef.current) {
      const loadGlow = 0.35 + (gpuUtil / 100) * 1.15;
      socGlowRef.current.emissiveIntensity =
        loadGlow + Math.sin(performance.now() * 0.004) * 0.16;
    }
  });

  const renderBlower = (ref: React.RefObject<THREE.Group | null>, x: number) => (
    <group position={[x, 0.06, 0]}>
      <mesh>
        <cylinderGeometry args={[0.21, 0.21, 0.042, 28]} />
        <meshStandardMaterial color="#272D38" metalness={0.78} roughness={0.32} />
      </mesh>
      <group ref={ref} position={[0, 0.022, 0]}>
        {[0, 1, 2, 3, 4, 5].map((b) => (
          <mesh key={b} rotation={[0, (b * Math.PI) / 3, 0]}>
            <boxGeometry args={[0.32, 0.01, 0.028]} />
            <meshStandardMaterial color="#64748B" metalness={0.85} roughness={0.22} />
          </mesh>
        ))}
        <mesh>
          <cylinderGeometry args={[0.052, 0.052, 0.018, 16]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.9} roughness={0.18} />
        </mesh>
      </group>
    </group>
  );

  return (
    <group scale={scale}>
      {/* Precision Matte Black Logic Board */}
      <RoundedBox args={[1.54, 0.04, 1.04]} radius={0.015} smoothness={4} castShadow receiveShadow>
        <meshStandardMaterial
          color={viewMode === 'thermal' ? '#1E293B' : '#101520'}
          metalness={0.35}
          roughness={0.55}
        />
      </RoundedBox>

      {/* Apple Silicon Interposer Package */}
      <RoundedBox
        args={[isUltra ? 0.68 : 0.48, 0.032, isUltra ? 0.64 : 0.44]}
        radius={0.012}
        smoothness={4}
        position={[0, 0.034, 0]}
        castShadow
      >
        <meshStandardMaterial
          color="#1E293B"
          emissive={viewMode === 'thermal' ? tempToThermalColor(dieTemp - 8) : '#000000'}
          emissiveIntensity={viewMode === 'thermal' ? 0.45 : 0}
          metalness={0.78}
          roughness={0.24}
        />
      </RoundedBox>

      {/* Silicon Die (glows with GPU utilization or Thermal Heatmap) */}
      {isUltra ? (
        <>
          <RoundedBox args={[0.38, 0.022, 0.19]} radius={0.008} smoothness={3} position={[0, 0.06, -0.115]}>
            <meshStandardMaterial
              ref={socGlowRef}
              color="#0B1324"
              emissive={accentColor}
              emissiveIntensity={0.8}
              metalness={0.95}
              roughness={0.12}
            />
          </RoundedBox>
          <RoundedBox args={[0.38, 0.022, 0.19]} radius={0.008} smoothness={3} position={[0, 0.06, 0.115]}>
            <meshStandardMaterial
              color="#0B1324"
              emissive={accentColor}
              emissiveIntensity={0.8}
              metalness={0.95}
              roughness={0.12}
            />
          </RoundedBox>
          <mesh position={[0, 0.058, 0]}>
            <boxGeometry args={[0.32, 0.016, 0.05]} />
            <meshStandardMaterial color="#38BDF8" emissive="#06B6D4" emissiveIntensity={0.9} />
          </mesh>
        </>
      ) : (
        <RoundedBox
          args={[isMax ? 0.35 : 0.25, 0.022, isMax ? 0.29 : 0.21]}
          radius={0.008}
          smoothness={3}
          position={[0, 0.06, 0]}
        >
          <meshStandardMaterial
            ref={socGlowRef}
            color="#0B1324"
            emissive={accentColor}
            emissiveIntensity={0.8}
            metalness={0.95}
            roughness={0.12}
          />
        </RoundedBox>
      )}

      {/* Unified Memory LPDDR5X Packages */}
      {dramStacks.map((pos, idx) => (
        <RoundedBox key={idx} args={[0.115, 0.026, 0.105]} radius={0.008} smoothness={3} position={pos}>
          <meshStandardMaterial
            color="#1E3A5F"
            emissive={liveSnapshot?.memoryPressure === 'oom' ? '#EF4444' : '#3B82F6'}
            emissiveIntensity={0.35 + ((liveSnapshot?.memoryUsageGiB ?? 12) / Math.max(16, simulation.config.memoryGiB)) * 0.7}
            metalness={0.65}
            roughness={0.28}
          />
        </RoundedBox>
      ))}

      {/* NVMe NAND Storage Modules (lights up amber during SSD load / swap) */}
      <RoundedBox args={[0.25, 0.024, 0.17]} radius={0.008} smoothness={3} position={[0.56, 0.036, 0.27]}>
        <meshStandardMaterial
          color="#1F242D"
          emissive={(liveSnapshot?.swapUsageGiB ?? 0) > 0.2 ? '#F59E0B' : (liveSnapshot?.ssdReadMBs ?? 0) > 100 ? '#38BDF8' : '#000000'}
          emissiveIntensity={0.85}
          metalness={0.55}
          roughness={0.38}
        />
      </RoundedBox>
      <RoundedBox args={[0.25, 0.024, 0.17]} radius={0.008} smoothness={3} position={[0.56, 0.036, -0.27]}>
        <meshStandardMaterial color="#1F242D" metalness={0.55} roughness={0.38} />
      </RoundedBox>

      {/* Thermal Solution — Copper Heatpipes + Dual Blowers (or Passive Graphite Spreader) */}
      {hasFan ? (
        <>
          <mesh position={[0, 0.072, -0.07]}>
            <boxGeometry args={[1.08, 0.016, 0.044]} />
            <meshStandardMaterial
              color="#B8734A"
              emissive={viewMode === 'thermal' ? tempToThermalColor(dieTemp - 10) : '#000000'}
              emissiveIntensity={viewMode === 'thermal' ? 0.55 : 0}
              metalness={0.92}
              roughness={0.22}
            />
          </mesh>
          <mesh position={[0, 0.072, 0.07]}>
            <boxGeometry args={[1.08, 0.016, 0.044]} />
            <meshStandardMaterial
              color="#B8734A"
              emissive={viewMode === 'thermal' ? tempToThermalColor(dieTemp - 12) : '#000000'}
              emissiveIntensity={viewMode === 'thermal' ? 0.45 : 0}
              metalness={0.92}
              roughness={0.22}
            />
          </mesh>
          {renderBlower(fanLeftRef, -0.55)}
          {dualFan && renderBlower(fanRightRef, 0.55)}
        </>
      ) : (
        <RoundedBox args={[1.12, 0.014, 0.56]} radius={0.005} smoothness={2} position={[0, 0.072, 0]}>
          <meshStandardMaterial
            color="#27272A"
            emissive={viewMode === 'thermal' ? tempToThermalColor(dieTemp - 10) : '#000000'}
            emissiveIntensity={viewMode === 'thermal' ? 0.6 : 0}
            metalness={0.88}
            roughness={0.22}
            transparent
            opacity={0.78}
          />
        </RoundedBox>
      )}

      {/* Contextual Telemetry Callouts */}
      <SceneLabel position={[0, 0.42, 0]}>
        <div className="whitespace-nowrap rounded border border-blue-400/50 bg-zinc-950/92 px-2.5 py-1 font-mono text-xs text-blue-100 shadow-lg">
          {viewMode === 'thermal'
            ? `${simulation.soc.shortName} · ${dieTemp.toFixed(1)}°C (${locale === 'ja' ? '概念熱モデル' : 'Conceptual'})`
            : `${simulation.soc.shortName} · GPU ${gpuUtil}% · ${simulation.soc.memoryBandwidthGBs} GB/s`}
        </div>
      </SceneLabel>
      <SceneLabel position={[0.78, 0.2, -0.46]}>
        <div className="whitespace-nowrap rounded border border-zinc-500/50 bg-zinc-950/92 px-2.5 py-1 font-mono text-xs text-zinc-100 shadow-lg">
          {hasFan
            ? `${fanRpm} RPM (${Math.round(fanDuty)}%)`
            : locale === 'ja'
              ? 'ファンレス（0 RPM・無音）'
              : 'Fanless (0 RPM · Silent)'}
        </div>
      </SceneLabel>
    </group>
  );
}

export function MacProductViewer({
  simulation,
  exploded,
  hardwareViewMode = 'product',
  liveSnapshot = null,
  reducedMotion,
  theme,
  locale,
}: Props) {
  const rootRef = useRef<THREE.Group>(null);
  const topShellRef = useRef<THREE.Group>(null);
  const screenRef = useRef<THREE.Group>(null);
  const explodeProgress = useRef(0);
  const swapProgress = useRef(1);

  const formFactor = simulation.macFamily.formFactor;
  const effectiveStatus = liveSnapshot?.status ?? simulation.overallStatus;
  const dieTemp = liveSnapshot?.temperatureC ?? 40;
  const chassisTemp = liveSnapshot?.chassisTemperatureC ?? 31;
  const isThermal = hardwareViewMode === 'thermal';
  const isXray = hardwareViewMode === 'xray';
  const isAirflow = hardwareViewMode === 'airflow';
  const showInternals = exploded || isXray || isThermal || isAirflow;
  const shellTransparent = exploded || isXray || isAirflow || isThermal;
  const shellOpacity = isXray ? 0.22 : isThermal ? 0.26 : isAirflow ? 0.32 : exploded ? 0.46 : 1;

  const accentColor = isThermal ? tempToThermalColor(dieTemp) : STATUS_ACCENT[effectiveStatus];
  const isPro = formFactor === 'macbook-pro';
  const isAir = formFactor === 'macbook-air';
  const isMini = formFactor === 'mac-mini';
  const isStudio = formFactor === 'mac-studio';
  const isImac = formFactor === 'imac';
  const isMacPro = formFactor === 'mac-pro';
  const isLargeBook = (simulation.macFamily.displaySizeInches ?? 14) > 15;

  useEffect(() => {
    if (!reducedMotion) {
      swapProgress.current = 0.88;
    }
  }, [simulation.macFamily.id, reducedMotion]);

  const aluminumSilver = theme === 'dark' ? '#DCE2EC' : '#D5DBE5';
  const spaceBlack = theme === 'dark' ? '#2E343F' : '#3C424E';
  // Keep Thermal View as refined smoked-aluminum glass revealing the glowing internal SoC + heatpipes!
  const bodyColor = isThermal ? '#1E293B' : isPro ? spaceBlack : aluminumSilver;
  const bodyEmissive = isThermal ? tempToThermalColor(chassisTemp + 14) : '#000000';
  const bodyEmissiveIntensity = isThermal ? 0.14 : 0;
  const bodyRoughness = isPro ? 0.23 : 0.17;

  const memRatio = Math.min(
    1,
    (liveSnapshot?.memoryUsageGiB ?? simulation.memory.totalAllocatedGiB) /
      Math.max(1, simulation.memory.physicalMemoryGiB),
  );
  const laptopW = isLargeBook ? 2.52 : 2.24;
  const laptopD = isLargeBook ? 1.66 : 1.52;

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta);
    const targetExplode = exploded ? 1 : 0;
    explodeProgress.current = THREE.MathUtils.lerp(
      explodeProgress.current,
      targetExplode,
      reducedMotion ? 1 : dt * 5.5,
    );
    swapProgress.current = THREE.MathUtils.lerp(
      swapProgress.current,
      1,
      reducedMotion ? 1 : dt * 6.5,
    );

    const e = explodeProgress.current;
    if (rootRef.current) {
      rootRef.current.scale.setScalar(swapProgress.current);
      rootRef.current.position.y =
        -0.24 + (reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 0.85) * 0.015);
    }
    if (topShellRef.current) {
      topShellRef.current.position.y = e * (isMacPro ? 1.2 : isStudio ? 1.08 : isMini ? 0.82 : 0.68);
    }
    if (screenRef.current && isImac) {
      screenRef.current.position.z = e * 0.65;
    }
  });

  const internalMode: HardwareViewMode | 'exploded' = exploded ? 'exploded' : hardwareViewMode;

  return (
    <>
      <OrbitControls
        enablePan={false}
        minDistance={2.8}
        maxDistance={7.8}
        maxPolarAngle={Math.PI / 2 - 0.04}
        autoRotate={!reducedMotion && !exploded}
        autoRotateSpeed={0.38}
      />

      <group ref={rootRef} position={[0, -0.24, 0]}>
        {/* Airflow Streamlines (Active Cooling Intake/Exhaust or Fanless Convection) */}
        {isAirflow && (
          <AirflowStreamlines
            hasFan={simulation.macFamily.hasFan}
            fanDutyPct={liveSnapshot?.fanDutyPct ?? (simulation.macFamily.hasFan ? 45 : 0)}
            tempC={dieTemp}
            reducedMotion={reducedMotion}
          />
        )}

        {/* MACBOOK AIR & MACBOOK PRO */}
        {(isAir || isPro) && (
          <group>
            {[-laptopW * 0.38, laptopW * 0.38].map((x) =>
              [-laptopD * 0.36, laptopD * 0.36].map((z) => (
                <mesh key={`${x}-${z}`} position={[x, -0.048, z]}>
                  <cylinderGeometry args={[0.072, 0.072, 0.02, 20]} />
                  <meshStandardMaterial color="#111317" roughness={0.85} />
                </mesh>
              )),
            )}

            <RoundedBox
              args={[laptopW, isAir ? 0.068 : 0.108, laptopD]}
              radius={isAir ? 0.026 : 0.042}
              smoothness={6}
              castShadow
              receiveShadow
            >
              <meshPhysicalMaterial
                color={bodyColor}
                emissive={bodyEmissive}
                emissiveIntensity={bodyEmissiveIntensity}
                metalness={0.88}
                roughness={bodyRoughness}
                clearcoat={0.32}
                clearcoatRoughness={0.2}
                transparent={shellTransparent}
                opacity={shellOpacity}
                depthWrite={!shellTransparent}
              />
            </RoundedBox>

            <UsbCPort position={[-laptopW / 2 - 0.002, 0, -0.24]} rotation={[0, Math.PI / 2, 0]} />
            <UsbCPort position={[-laptopW / 2 - 0.002, 0, -0.07]} rotation={[0, Math.PI / 2, 0]} />
            {isPro && (
              <>
                <UsbCPort position={[laptopW / 2 + 0.002, 0, -0.22]} rotation={[0, Math.PI / 2, 0]} />
                <RoundedBox args={[0.014, 0.022, 0.19]} radius={0.005} position={[laptopW / 2 + 0.002, 0, 0.02]}>
                  <meshStandardMaterial color="#111317" roughness={0.6} />
                </RoundedBox>
                <RoundedBox args={[0.012, 0.016, 0.42]} radius={0.004} position={[-laptopW / 2 + 0.004, -0.032, 0.3]}>
                  <meshStandardMaterial color="#090B0E" roughness={0.8} />
                </RoundedBox>
                <RoundedBox args={[0.012, 0.016, 0.42]} radius={0.004} position={[laptopW / 2 - 0.004, -0.032, 0.3]}>
                  <meshStandardMaterial color="#090B0E" roughness={0.8} />
                </RoundedBox>
              </>
            )}

            {showInternals && (
              <group position={[0, 0.045, 0]}>
                <SchematicInternals
                  simulation={simulation}
                  viewMode={internalMode}
                  liveSnapshot={liveSnapshot}
                  reducedMotion={reducedMotion}
                  locale={locale}
                  scale={isLargeBook ? 1.1 : 1.0}
                />
              </group>
            )}

            <group ref={topShellRef}>
              {!isXray && !isAirflow && (
                <>
                  <RoundedBox
                    args={[laptopW - 0.012, 0.024, laptopD - 0.012]}
                    radius={0.009}
                    smoothness={4}
                    position={[0, isAir ? 0.032 : 0.056, 0]}
                    castShadow
                  >
                    <meshPhysicalMaterial
                      color={bodyColor}
                      emissive={bodyEmissive}
                      emissiveIntensity={bodyEmissiveIntensity}
                      metalness={0.86}
                      roughness={bodyRoughness}
                      clearcoat={0.25}
                      transparent={isThermal}
                      opacity={isThermal ? 0.72 : 1}
                    />
                  </RoundedBox>
                  <RoundedBox
                    args={[0.36, 0.02, 0.04]}
                    radius={0.008}
                    position={[0, isAir ? 0.038 : 0.062, laptopD / 2 - 0.01]}
                  >
                    <meshStandardMaterial color="#181B22" metalness={0.5} roughness={0.45} />
                  </RoundedBox>
                  <RoundedBox
                    args={[1.72, 0.012, 0.66]}
                    radius={0.004}
                    position={[0, isAir ? 0.046 : 0.07, -0.14]}
                  >
                    <meshStandardMaterial color="#0D0F14" roughness={0.65} metalness={0.2} />
                  </RoundedBox>
                  <KeyboardArray width={1.7} depth={0.64} y={isAir ? 0.054 : 0.078} />
                  {isPro && (
                    <>
                      <mesh position={[-laptopW * 0.42, 0.07, -0.14]}>
                        <boxGeometry args={[0.14, 0.005, 0.6]} />
                        <meshStandardMaterial color="#232730" roughness={0.75} metalness={0.4} />
                      </mesh>
                      <mesh position={[laptopW * 0.42, 0.07, -0.14]}>
                        <boxGeometry args={[0.14, 0.005, 0.6]} />
                        <meshStandardMaterial color="#232730" roughness={0.75} metalness={0.4} />
                      </mesh>
                    </>
                  )}
                  <RoundedBox
                    args={[0.8, 0.009, 0.48]}
                    radius={0.003}
                    position={[0, isAir ? 0.045 : 0.069, 0.43]}
                  >
                    <meshPhysicalMaterial
                      color={isPro ? '#30353F' : '#C6CCD6'}
                      metalness={0.72}
                      roughness={0.18}
                      clearcoat={0.6}
                    />
                  </RoundedBox>
                </>
              )}

              <mesh
                position={[0, isAir ? 0.055 : 0.082, -laptopD / 2 + 0.05]}
                rotation={[0, 0, Math.PI / 2]}
              >
                <cylinderGeometry args={[0.022, 0.022, laptopW * 0.72, 16]} />
                <meshStandardMaterial color="#111317" roughness={0.4} metalness={0.6} />
              </mesh>

              <group position={[0, isAir ? 0.06 : 0.088, -laptopD / 2 + 0.04]} rotation={[-0.2, 0, 0]}>
                <RoundedBox
                  args={[laptopW, isLargeBook ? 1.56 : 1.42, 0.036]}
                  radius={0.015}
                  smoothness={6}
                  position={[0, isLargeBook ? 0.78 : 0.71, -0.022]}
                  castShadow
                >
                  <meshPhysicalMaterial
                    color={isThermal ? spaceBlack : bodyColor}
                    metalness={0.9}
                    roughness={bodyRoughness}
                    clearcoat={0.35}
                    transparent={shellTransparent}
                    opacity={shellTransparent ? 0.35 : 1}
                  />
                </RoundedBox>
                <RoundedBox
                  args={[laptopW - 0.045, (isLargeBook ? 1.56 : 1.42) - 0.045, 0.009]}
                  radius={0.003}
                  position={[0, isLargeBook ? 0.78 : 0.71, -0.003]}
                >
                  <meshPhysicalMaterial color="#05070B" roughness={0.06} metalness={0.15} clearcoat={1} />
                </RoundedBox>
                <mesh position={[0, isLargeBook ? 0.78 : 0.71, 0.003]}>
                  <planeGeometry args={[laptopW - 0.14, (isLargeBook ? 1.56 : 1.42) - 0.14]} />
                  <meshStandardMaterial
                    color="#09101E"
                    emissive={isThermal ? tempToThermalColor(dieTemp) : '#1E3A5F'}
                    emissiveIntensity={0.22}
                    roughness={0.12}
                    metalness={0.2}
                  />
                </mesh>
                <mesh position={[0, isLargeBook ? 1.485 : 1.345, 0.005]}>
                  <boxGeometry args={[0.26, 0.052, 0.004]} />
                  <meshStandardMaterial color="#05070B" roughness={0.2} />
                </mesh>
                <mesh position={[0, 0.42, 0.005]}>
                  <planeGeometry args={[1.4, 0.05]} />
                  <meshStandardMaterial color="#1E293B" />
                </mesh>
                <mesh position={[-0.7 + memRatio * 0.7, 0.42, 0.006]}>
                  <planeGeometry args={[Math.max(0.06, memRatio * 1.4), 0.05]} />
                  <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.2} />
                </mesh>
              </group>
            </group>
          </group>
        )}

        {/* MAC MINI */}
        {isMini && (
          <group>
            <mesh position={[0, -0.055, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.58, 0.54, 0.08, 44]} />
              <meshStandardMaterial color="#12141A" roughness={0.55} metalness={0.25} />
            </mesh>
            <mesh position={[0, -0.015, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.56, 0.012, 12, 48]} />
              <meshStandardMaterial color="#07080B" roughness={0.8} />
            </mesh>

            {showInternals && (
              <group position={[0, 0.08, 0]}>
                <SchematicInternals
                  simulation={simulation}
                  viewMode={internalMode}
                  liveSnapshot={liveSnapshot}
                  reducedMotion={reducedMotion}
                  locale={locale}
                  scale={0.76}
                />
              </group>
            )}

            <group ref={topShellRef}>
              <RoundedBox
                args={[1.42, 0.56, 1.42]}
                radius={0.13}
                smoothness={7}
                position={[0, 0.26, 0]}
                castShadow
                receiveShadow
              >
                <meshPhysicalMaterial
                  color={bodyColor}
                  emissive={bodyEmissive}
                  emissiveIntensity={bodyEmissiveIntensity}
                  metalness={0.9}
                  roughness={0.18}
                  clearcoat={0.35}
                  clearcoatRoughness={0.16}
                  transparent={shellTransparent || isThermal}
                  opacity={isThermal ? 0.65 : shellOpacity}
                  depthWrite={!shellTransparent}
                />
              </RoundedBox>
              <UsbCPort position={[-0.28, 0.16, 0.71]} />
              <UsbCPort position={[-0.13, 0.16, 0.71]} />
              <mesh position={[0.04, 0.16, 0.712]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.022, 0.022, 0.01, 16]} />
                <meshStandardMaterial color="#18181B" metalness={0.7} roughness={0.3} />
              </mesh>
              <mesh position={[0.4, 0.14, 0.712]}>
                <sphereGeometry args={[0.02, 16, 16]} />
                <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={2.0} />
              </mesh>
            </group>
          </group>
        )}

        {/* MAC STUDIO */}
        {isStudio && (
          <group>
            <mesh position={[0, -0.055, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.84, 0.8, 0.1, 48]} />
              <meshStandardMaterial color="#111319" roughness={0.48} metalness={0.35} />
            </mesh>
            <mesh position={[0, -0.005, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.83, 0.014, 12, 56]} />
              <meshStandardMaterial color="#272C36" metalness={0.8} roughness={0.28} />
            </mesh>

            {showInternals && (
              <group position={[0, 0.14, 0]}>
                <SchematicInternals
                  simulation={simulation}
                  viewMode={internalMode}
                  liveSnapshot={liveSnapshot}
                  reducedMotion={reducedMotion}
                  locale={locale}
                  scale={1.04}
                />
              </group>
            )}

            <group ref={topShellRef}>
              <RoundedBox
                args={[1.9, 0.92, 1.9]}
                radius={0.14}
                smoothness={8}
                position={[0, 0.46, 0]}
                castShadow
                receiveShadow
              >
                <meshPhysicalMaterial
                  color={bodyColor}
                  emissive={bodyEmissive}
                  emissiveIntensity={bodyEmissiveIntensity}
                  metalness={0.9}
                  roughness={0.17}
                  clearcoat={0.38}
                  clearcoatRoughness={0.16}
                  transparent={shellTransparent || isThermal}
                  opacity={isThermal ? 0.62 : shellOpacity}
                  depthWrite={!shellTransparent}
                />
              </RoundedBox>

              <UsbCPort position={[-0.42, 0.21, 0.95]} />
              <UsbCPort position={[-0.26, 0.21, 0.95]} />
              <RoundedBox args={[0.23, 0.026, 0.016]} radius={0.006} position={[-0.01, 0.21, 0.95]}>
                <meshStandardMaterial color="#14161C" roughness={0.5} metalness={0.4} />
              </RoundedBox>
              <mesh position={[0.62, 0.17, 0.952]}>
                <sphereGeometry args={[0.022, 16, 16]} />
                <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={2.2} />
              </mesh>
              <RoundedBox args={[1.34, 0.34, 0.016]} radius={0.006} position={[0, 0.6, -0.952]}>
                <meshStandardMaterial color="#1F232C" roughness={0.75} metalness={0.4} />
              </RoundedBox>
            </group>
          </group>
        )}

        {/* iMAC 24" */}
        {isImac && (
          <group position={[0, 0.1, 0]}>
            <RoundedBox args={[0.76, 0.032, 0.64]} radius={0.012} smoothness={4} position={[0, -0.18, 0.06]} castShadow receiveShadow>
              <meshPhysicalMaterial color={aluminumSilver} metalness={0.9} roughness={0.18} clearcoat={0.3} />
            </RoundedBox>
            <RoundedBox args={[0.54, 1.02, 0.036]} radius={0.014} smoothness={4} position={[0, 0.34, -0.22]} castShadow>
              <meshPhysicalMaterial color={aluminumSilver} metalness={0.9} roughness={0.18} clearcoat={0.3} />
            </RoundedBox>
            <RoundedBox args={[2.46, 1.66, 0.056]} radius={0.024} smoothness={5} position={[0, 0.94, -0.05]} castShadow>
              <meshPhysicalMaterial
                color={isThermal ? bodyColor : '#2563EB'}
                emissive={bodyEmissive}
                emissiveIntensity={bodyEmissiveIntensity}
                metalness={0.68}
                roughness={0.24}
                clearcoat={0.35}
                transparent={shellTransparent}
                opacity={shellOpacity}
              />
            </RoundedBox>
            {showInternals && (
              <group position={[0, 0.36, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
                <SchematicInternals
                  simulation={simulation}
                  viewMode={internalMode}
                  liveSnapshot={liveSnapshot}
                  reducedMotion={reducedMotion}
                  locale={locale}
                  scale={0.72}
                />
              </group>
            )}
            <group ref={screenRef}>
              <RoundedBox args={[2.44, 1.38, 0.018]} radius={0.006} position={[0, 1.08, 0.0]}>
                <meshPhysicalMaterial color="#F1F5F9" roughness={0.15} metalness={0.05} clearcoat={0.9} transparent={shellTransparent} opacity={shellTransparent ? 0.35 : 1} />
              </RoundedBox>
              <mesh position={[0, 1.08, 0.012]}>
                <planeGeometry args={[2.28, 1.22]} />
                <meshStandardMaterial color="#0A1224" emissive="#1E40AF" emissiveIntensity={0.28} roughness={0.1} />
              </mesh>
              <mesh position={[-0.82 + memRatio * 0.82, 0.8, 0.016]}>
                <planeGeometry args={[Math.max(0.08, memRatio * 1.64), 0.075]} />
                <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.2} />
              </mesh>
              <RoundedBox args={[2.44, 0.27, 0.02]} radius={0.006} position={[0, 0.24, 0.0]}>
                <meshPhysicalMaterial color="#93C5FD" metalness={0.35} roughness={0.32} clearcoat={0.25} />
              </RoundedBox>
            </group>
          </group>
        )}

        {/* MAC PRO TOWER */}
        {isMacPro && (
          <group position={[0, 0.04, 0]}>
            {[-0.42, 0.42].map((x) =>
              [-0.64, 0.64].map((z) => (
                <mesh key={`${x}-${z}`} position={[x, -0.04, z]} castShadow>
                  <cylinderGeometry args={[0.042, 0.042, 0.14, 20]} />
                  <meshStandardMaterial color="#E4E4E7" metalness={0.96} roughness={0.1} />
                </mesh>
              )),
            )}
            {showInternals && (
              <group position={[0, 0.72, 0]} rotation={[0, 0, Math.PI / 2]}>
                <SchematicInternals
                  simulation={simulation}
                  viewMode={internalMode}
                  liveSnapshot={liveSnapshot}
                  reducedMotion={reducedMotion}
                  locale={locale}
                  scale={1.0}
                />
              </group>
            )}
            <group ref={topShellRef}>
              <RoundedBox args={[0.98, 1.62, 1.62]} radius={0.08} smoothness={6} position={[0, 0.82, 0]} castShadow receiveShadow>
                <meshPhysicalMaterial
                  color={bodyColor}
                  emissive={bodyEmissive}
                  emissiveIntensity={bodyEmissiveIntensity}
                  metalness={0.92}
                  roughness={0.18}
                  clearcoat={0.35}
                  transparent={shellTransparent || isThermal}
                  opacity={isThermal ? 0.6 : shellOpacity}
                  depthWrite={!shellTransparent}
                />
              </RoundedBox>
              {[-0.36, 0.36].map((x) => (
                <RoundedBox key={x} args={[0.055, 0.16, 1.52]} radius={0.022} position={[x, 1.7, 0]}>
                  <meshStandardMaterial color="#E4E4E7" metalness={0.96} roughness={0.1} />
                </RoundedBox>
              ))}
              <RoundedBox args={[0.72, 1.24, 0.018]} radius={0.006} position={[0, 0.82, 0.81]}>
                <meshStandardMaterial color="#272B35" roughness={0.65} metalness={0.55} />
              </RoundedBox>
              <mesh position={[0, 1.56, 0.815]}>
                <sphereGeometry args={[0.026, 16, 16]} />
                <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={2.0} />
              </mesh>
            </group>
          </group>
        )}

        {/* Status / Thermal Halo */}
        <mesh position={[0, -0.135, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.64, 1.665, 80]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={0.65}
            transparent
            opacity={theme === 'dark' ? 0.48 : 0.36}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      <mesh position={[0, -0.385, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[5.8, 64]} />
        <meshStandardMaterial
          color={theme === 'dark' ? '#0E131D' : '#F6F8FB'}
          roughness={0.94}
          metalness={0.04}
        />
      </mesh>

      <ContactShadows
        position={[0, -0.375, 0]}
        opacity={theme === 'dark' ? 0.65 : 0.36}
        scale={7.8}
        blur={2.1}
        far={3.2}
      />
    </>
  );
}
