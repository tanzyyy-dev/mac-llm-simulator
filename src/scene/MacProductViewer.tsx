import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ContactShadows, Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { CompatibilityStatus } from '@/schemas';
import type { Locale, WorkloadSimulationResult } from '@/types';

interface Props {
  simulation: WorkloadSimulationResult;
  exploded: boolean;
  reducedMotion: boolean;
  theme: 'dark' | 'light';
  locale: Locale;
}

const STATUS_ACCENT: Record<CompatibilityStatus, string> = {
  comfortable: '#10B981',
  runnable: '#06B6D4',
  tight: '#F59E0B',
  constrained: '#F97316',
  insufficient_memory: '#EF4444',
  unsupported: '#64748B',
  unverified: '#A78BFA',
};

function SchematicInternals({
  simulation,
  exploded,
  reducedMotion,
  locale,
  scale = 1,
}: {
  simulation: WorkloadSimulationResult;
  exploded: boolean;
  reducedMotion: boolean;
  locale: Locale;
  scale?: number;
}) {
  const fanLeftRef = useRef<THREE.Mesh>(null);
  const fanRightRef = useRef<THREE.Mesh>(null);
  const socGlowRef = useRef<THREE.MeshStandardMaterial>(null);

  const isUltra = simulation.soc.tier === 'ultra';
  const isMax = simulation.soc.tier === 'max';
  const hasFan = simulation.macFamily.hasFan;
  const dualFan =
    simulation.macFamily.cooling === 'dual-fan' ||
    simulation.macFamily.cooling === 'workstation-active';
  const accentColor = STATUS_ACCENT[simulation.overallStatus];

  const dramStacks = useMemo(() => {
    const count = isUltra ? 8 : isMax ? 4 : simulation.soc.tier === 'pro' ? 3 : 2;
    const positions: Array<[number, number, number]> = [];
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2) - (Math.ceil(count / 2) - 1) / 2;
      positions.push([side * (isUltra ? 0.42 : 0.3), 0.045, row * 0.14]);
    }
    return positions;
  }, [isUltra, isMax, simulation.soc.tier]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    const speed = exploded ? 3.5 : 1.5;
    if (fanLeftRef.current) fanLeftRef.current.rotation.y += delta * speed;
    if (fanRightRef.current) fanRightRef.current.rotation.y -= delta * speed;
    if (socGlowRef.current) {
      socGlowRef.current.emissiveIntensity =
        0.45 + Math.sin(performance.now() * 0.0025) * 0.15;
    }
  });

  return (
    <group scale={scale}>
      {/* Logic Board Substrate */}
      <mesh position={[0, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.55, 0.04, 1.05]} />
        <meshStandardMaterial color="#0F172A" metalness={0.35} roughness={0.55} />
      </mesh>

      {/* Apple Silicon Package Substrate */}
      <mesh position={[0, 0.035, 0]} castShadow>
        <boxGeometry args={[isUltra ? 0.65 : 0.46, 0.03, isUltra ? 0.62 : 0.42]} />
        <meshStandardMaterial color="#1E293B" metalness={0.7} roughness={0.28} />
      </mesh>

      {/* Silicon Die (Dual die for UltraFusion!) */}
      {isUltra ? (
        <>
          <mesh position={[0, 0.058, -0.11]}>
            <boxGeometry args={[0.38, 0.02, 0.18]} />
            <meshStandardMaterial
              ref={socGlowRef}
              color="#0B1324"
              emissive={accentColor}
              emissiveIntensity={0.45}
              metalness={0.92}
              roughness={0.14}
            />
          </mesh>
          <mesh position={[0, 0.058, 0.11]}>
            <boxGeometry args={[0.38, 0.02, 0.18]} />
            <meshStandardMaterial
              color="#0B1324"
              emissive={accentColor}
              emissiveIntensity={0.45}
              metalness={0.92}
              roughness={0.14}
            />
          </mesh>
          {/* UltraFusion Interconnect Bridge */}
          <mesh position={[0, 0.055, 0]}>
            <boxGeometry args={[0.32, 0.015, 0.05]} />
            <meshStandardMaterial color="#38BDF8" emissive="#06B6D4" emissiveIntensity={0.8} />
          </mesh>
        </>
      ) : (
        <mesh position={[0, 0.058, 0]}>
          <boxGeometry args={[isMax ? 0.34 : 0.24, 0.02, isMax ? 0.28 : 0.2]} />
          <meshStandardMaterial
            ref={socGlowRef}
            color="#0B1324"
            emissive={accentColor}
            emissiveIntensity={0.45}
            metalness={0.92}
            roughness={0.14}
          />
        </mesh>
      )}

      {/* Unified Memory LPDDR5X Packages */}
      {dramStacks.map((pos, idx) => (
        <mesh key={idx} position={pos}>
          <boxGeometry args={[0.11, 0.025, 0.1]} />
          <meshStandardMaterial
            color="#1E3A5F"
            emissive="#3B82F6"
            emissiveIntensity={0.28}
            metalness={0.6}
            roughness={0.3}
          />
        </mesh>
      ))}

      {/* NVMe NAND Storage Modules */}
      <mesh position={[0.56, 0.035, 0.26]}>
        <boxGeometry args={[0.24, 0.022, 0.16]} />
        <meshStandardMaterial color="#18181B" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0.56, 0.035, -0.26]}>
        <boxGeometry args={[0.24, 0.022, 0.16]} />
        <meshStandardMaterial color="#18181B" metalness={0.5} roughness={0.4} />
      </mesh>

      {/* Thermal Solution: Active Blowers vs Fanless Spreader */}
      {hasFan ? (
        <>
          <mesh ref={fanLeftRef} position={[-0.56, 0.07, 0]}>
            <cylinderGeometry args={[0.21, 0.21, 0.05, 16]} />
            <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.3} wireframe={false} />
          </mesh>
          {dualFan && (
            <mesh ref={fanRightRef} position={[0.56, 0.07, 0]}>
              <cylinderGeometry args={[0.21, 0.21, 0.05, 16]} />
              <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.3} />
            </mesh>
          )}
        </>
      ) : (
        <mesh position={[0, 0.075, 0]}>
          <boxGeometry args={[1.1, 0.012, 0.55]} />
          <meshStandardMaterial color="#27272A" metalness={0.85} roughness={0.25} transparent opacity={0.75} />
        </mesh>
      )}

      {/* Exploded Callouts */}
      {exploded && (
        <>
          <Html position={[0, 0.36, 0]} center>
            <div className="pointer-events-none whitespace-nowrap rounded-md border border-blue-400/50 bg-zinc-950/92 px-2 py-0.5 font-mono text-[10px] text-blue-200 shadow-lg backdrop-blur">
              {simulation.soc.shortName} · {simulation.soc.memoryBandwidthGBs} GB/s
            </div>
          </Html>
          <Html position={[-0.78, 0.16, 0.48]} center>
            <div className="pointer-events-none whitespace-nowrap rounded-md border border-cyan-400/50 bg-zinc-950/92 px-2 py-0.5 font-mono text-[10px] text-cyan-200 shadow-lg backdrop-blur">
              {simulation.config.memoryGiB} GB {locale === 'ja' ? 'ユニファイドメモリ' : 'Unified Memory'}
            </div>
          </Html>
          <Html position={[0.78, 0.16, -0.45]} center>
            <div className="pointer-events-none whitespace-nowrap rounded-md border border-zinc-500/50 bg-zinc-950/92 px-2 py-0.5 font-mono text-[10px] text-zinc-200 shadow-lg backdrop-blur">
              {hasFan
                ? locale === 'ja'
                  ? 'アクティブ冷却'
                  : 'Active Cooling'
                : locale === 'ja'
                  ? 'ファンレス放熱'
                  : 'Fanless Spreader'}
            </div>
          </Html>
        </>
      )}
    </group>
  );
}

export function MacProductViewer({
  simulation,
  exploded,
  reducedMotion,
  theme,
  locale,
}: Props) {
  const rootRef = useRef<THREE.Group>(null);
  const topShellRef = useRef<THREE.Group>(null);
  const screenRef = useRef<THREE.Group>(null);
  const explodeProgress = useRef(0);

  const formFactor = simulation.macFamily.formFactor;
  const accentColor = STATUS_ACCENT[simulation.overallStatus];
  const isPro = formFactor === 'macbook-pro';
  const isAir = formFactor === 'macbook-air';
  const isMini = formFactor === 'mac-mini';
  const isStudio = formFactor === 'mac-studio';
  const isImac = formFactor === 'imac';
  const isMacPro = formFactor === 'mac-pro';

  const metalColor = isPro ? '#525760' : '#C8CDD4';
  const metalRoughness = isPro ? 0.24 : 0.19;
  const memRatio = Math.min(1, simulation.memory.totalAllocatedGiB / Math.max(1, simulation.memory.physicalMemoryGiB));

  useFrame((state, delta) => {
    const targetExplode = exploded ? 1 : 0;
    explodeProgress.current = THREE.MathUtils.lerp(
      explodeProgress.current,
      targetExplode,
      reducedMotion ? 1 : Math.min(1, delta * 5.5),
    );
    const e = explodeProgress.current;

    if (rootRef.current && !reducedMotion) {
      rootRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.9) * 0.03;
    }
    if (topShellRef.current) {
      topShellRef.current.position.y = e * (isMacPro ? 1.25 : isStudio ? 1.08 : isMini ? 0.78 : 0.65);
    }
    if (screenRef.current && isImac) {
      screenRef.current.position.z = e * 0.62;
    }
  });

  return (
    <>
      <OrbitControls
        enablePan={false}
        minDistance={2.2}
        maxDistance={7.5}
        maxPolarAngle={Math.PI / 2 - 0.05}
        autoRotate={!reducedMotion && !exploded}
        autoRotateSpeed={0.55}
      />

      <group ref={rootRef} position={[0, -0.2, 0]}>
        {/* MACBOOK AIR & MACBOOK PRO */}
        {(isAir || isPro) && (
          <group>
            {/* Bottom Chassis */}
            <mesh position={[0, 0, 0]} castShadow receiveShadow>
              <boxGeometry args={[isPro && (simulation.macFamily.displaySizeInches ?? 14) > 15 ? 2.55 : 2.25, isAir ? 0.065 : 0.11, 1.55]} />
              <meshPhysicalMaterial
                color={metalColor}
                metalness={0.86}
                roughness={metalRoughness}
                clearcoat={0.25}
              />
            </mesh>

            {/* Internal Schematic Board */}
            <group position={[0, 0.05, 0]}>
              <SchematicInternals
                simulation={simulation}
                exploded={exploded}
                reducedMotion={reducedMotion}
                locale={locale}
                scale={1.08}
              />
            </group>

            {/* Top Deck + Hinged Display Lid (lifts during Exploded View) */}
            <group ref={topShellRef}>
              {/* Top Keyboard Deck */}
              <mesh position={[0, isAir ? 0.045 : 0.072, 0]} castShadow>
                <boxGeometry args={[isPro && (simulation.macFamily.displaySizeInches ?? 14) > 15 ? 2.53 : 2.23, 0.022, 1.53]} />
                <meshPhysicalMaterial color={metalColor} metalness={0.85} roughness={0.22} />
              </mesh>
              {/* Recessed Keyboard Well */}
              <mesh position={[0, isAir ? 0.058 : 0.086, -0.14]}>
                <boxGeometry args={[1.76, 0.008, 0.68]} />
                <meshStandardMaterial color="#111318" roughness={0.6} metalness={0.2} />
              </mesh>
              {/* Force Touch Trackpad */}
              <mesh position={[0, isAir ? 0.058 : 0.086, 0.44]}>
                <boxGeometry args={[0.78, 0.006, 0.48]} />
                <meshStandardMaterial color={isPro ? '#3F444C' : '#B5BBC4'} metalness={0.75} roughness={0.25} />
              </mesh>

              {/* Hinged Display Assembly */}
              <group position={[0, isAir ? 0.06 : 0.09, -0.76]} rotation={[-0.26, 0, 0]}>
                {/* Lid Aluminum Shell */}
                <mesh position={[0, 0.75, -0.025]} castShadow>
                  <boxGeometry args={[isPro && (simulation.macFamily.displaySizeInches ?? 14) > 15 ? 2.54 : 2.24, 1.48, 0.032]} />
                  <meshPhysicalMaterial color={metalColor} metalness={0.88} roughness={0.2} clearcoat={0.3} />
                </mesh>
                {/* Display Glass Bezel */}
                <mesh position={[0, 0.75, -0.005]}>
                  <planeGeometry args={[isPro && (simulation.macFamily.displaySizeInches ?? 14) > 15 ? 2.46 : 2.16, 1.41]} />
                  <meshPhysicalMaterial color="#05070B" roughness={0.08} metalness={0.1} clearcoat={1} />
                </mesh>
                {/* Active Display Telemetry Bar (Synced with live memory usage!) */}
                <mesh position={[0, 0.75, -0.002]}>
                  <planeGeometry args={[1.86, 1.1]} />
                  <meshStandardMaterial
                    color="#090D16"
                    emissive="#1E3A8A"
                    emissiveIntensity={0.28}
                    roughness={0.15}
                  />
                </mesh>
                {/* Live Memory Telemetry Strip on Screen */}
                <mesh position={[-0.75 + memRatio * 0.75, 0.45, 0.002]}>
                  <planeGeometry args={[Math.max(0.06, memRatio * 1.5), 0.08]} />
                  <meshStandardMaterial
                    color={accentColor}
                    emissive={accentColor}
                    emissiveIntensity={1.1}
                  />
                </mesh>
              </group>
            </group>
          </group>
        )}

        {/* MAC MINI */}
        {isMini && (
          <group>
            {/* Black Base Pedestal */}
            <mesh position={[0, -0.06, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.62, 0.56, 0.08, 32]} />
              <meshStandardMaterial color="#14161A" roughness={0.5} metalness={0.2} />
            </mesh>
            {/* Internal Hardware */}
            <group position={[0, 0.08, 0]}>
              <SchematicInternals
                simulation={simulation}
                exploded={exploded}
                reducedMotion={reducedMotion}
                locale={locale}
                scale={0.78}
              />
            </group>
            {/* Unibody Enclosure */}
            <group ref={topShellRef}>
              <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
                <boxGeometry args={[1.45, 0.54, 1.45]} />
                <meshPhysicalMaterial
                  color="#D2D6DC"
                  metalness={0.88}
                  roughness={0.18}
                  clearcoat={0.3}
                  transparent={exploded}
                  opacity={exploded ? 0.55 : 1}
                />
              </mesh>
              {/* Front Ports & Status LED */}
              <mesh position={[-0.36, 0.16, 0.728]}>
                <boxGeometry args={[0.08, 0.03, 0.01]} />
                <meshStandardMaterial color="#18181B" />
              </mesh>
              <mesh position={[-0.22, 0.16, 0.728]}>
                <boxGeometry args={[0.08, 0.03, 0.01]} />
                <meshStandardMaterial color="#18181B" />
              </mesh>
              <mesh position={[0.45, 0.12, 0.728]}>
                <sphereGeometry args={[0.022, 16, 16]} />
                <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.8} />
              </mesh>
            </group>
          </group>
        )}

        {/* MAC STUDIO */}
        {isStudio && (
          <group>
            {/* Circular Dark Base Intake */}
            <mesh position={[0, -0.05, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.92, 0.86, 0.1, 40]} />
              <meshStandardMaterial color="#111318" roughness={0.45} metalness={0.3} />
            </mesh>
            {/* High-power Internal Stack */}
            <group position={[0, 0.14, 0]}>
              <SchematicInternals
                simulation={simulation}
                exploded={exploded}
                reducedMotion={reducedMotion}
                locale={locale}
                scale={1.08}
              />
            </group>
            {/* Tall Machined Aluminum Cube */}
            <group ref={topShellRef}>
              <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
                <boxGeometry args={[1.95, 0.96, 1.95]} />
                <meshPhysicalMaterial
                  color="#CFD4DC"
                  metalness={0.9}
                  roughness={0.17}
                  clearcoat={0.35}
                  transparent={exploded}
                  opacity={exploded ? 0.52 : 1}
                />
              </mesh>
              {/* Front Thunderbolt 5 + SDXC Slot */}
              <mesh position={[-0.45, 0.22, 0.978]}>
                <boxGeometry args={[0.1, 0.035, 0.01]} />
                <meshStandardMaterial color="#111318" />
              </mesh>
              <mesh position={[-0.28, 0.22, 0.978]}>
                <boxGeometry args={[0.1, 0.035, 0.01]} />
                <meshStandardMaterial color="#111318" />
              </mesh>
              <mesh position={[-0.02, 0.22, 0.978]}>
                <boxGeometry args={[0.24, 0.025, 0.01]} />
                <meshStandardMaterial color="#111318" />
              </mesh>
              {/* Status LED */}
              <mesh position={[0.66, 0.16, 0.978]}>
                <sphereGeometry args={[0.026, 16, 16]} />
                <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={2.0} />
              </mesh>
            </group>
          </group>
        )}

        {/* iMAC 24" */}
        {isImac && (
          <group position={[0, 0.15, 0]}>
            {/* L-shaped Aluminum Stand */}
            <mesh position={[0, -0.18, 0.05]} castShadow receiveShadow>
              <boxGeometry args={[0.76, 0.035, 0.65]} />
              <meshPhysicalMaterial color="#C8CDD4" metalness={0.88} roughness={0.18} />
            </mesh>
            <mesh position={[0, 0.35, -0.22]} castShadow>
              <boxGeometry args={[0.58, 1.05, 0.04]} />
              <meshPhysicalMaterial color="#C8CDD4" metalness={0.88} roughness={0.18} />
            </mesh>
            {/* Rear Chassis */}
            <mesh position={[0, 0.95, -0.06]} castShadow>
              <boxGeometry args={[2.55, 1.72, 0.06]} />
              <meshPhysicalMaterial color="#2563EB" metalness={0.62} roughness={0.28} />
            </mesh>
            {/* Compact Logic Board inside Chin */}
            <group position={[0, 0.36, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
              <SchematicInternals
                simulation={simulation}
                exploded={exploded}
                reducedMotion={reducedMotion}
                locale={locale}
                scale={0.75}
              />
            </group>
            {/* Front Glass Display (floats forward on Exploded View) */}
            <group ref={screenRef}>
              <mesh position={[0, 1.06, 0.0]} castShadow>
                <boxGeometry args={[2.52, 1.42, 0.02]} />
                <meshPhysicalMaterial color="#0A0D14" roughness={0.1} metalness={0.1} clearcoat={1} />
              </mesh>
              <mesh position={[0, 0.22, 0.0]}>
                <boxGeometry args={[2.52, 0.26, 0.022]} />
                <meshPhysicalMaterial color="#93C5FD" metalness={0.4} roughness={0.35} />
              </mesh>
              <mesh position={[-0.9 + memRatio * 0.9, 0.8, 0.015]}>
                <planeGeometry args={[Math.max(0.08, memRatio * 1.8), 0.1]} />
                <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.0} />
              </mesh>
            </group>
          </group>
        )}

        {/* MAC PRO TOWER */}
        {isMacPro && (
          <group position={[0, 0.05, 0]}>
            {/* Stainless Frame Feet */}
            {[-0.45, 0.45].map((x) =>
              [-0.65, 0.65].map((z) => (
                <mesh key={`${x}-${z}`} position={[x, -0.04, z]} castShadow>
                  <cylinderGeometry args={[0.045, 0.045, 0.14, 16]} />
                  <meshStandardMaterial color="#D4D4D8" metalness={0.95} roughness={0.12} />
                </mesh>
              )),
            )}
            {/* Internal Workstation Core */}
            <group position={[0, 0.72, 0]} rotation={[0, 0, Math.PI / 2]}>
              <SchematicInternals
                simulation={simulation}
                exploded={exploded}
                reducedMotion={reducedMotion}
                locale={locale}
                scale={1.05}
              />
            </group>
            {/* Outer Aluminum Enclosure */}
            <group ref={topShellRef}>
              <mesh position={[0, 0.85, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.98, 1.68, 1.65]} />
                <meshPhysicalMaterial
                  color="#D2D6DC"
                  metalness={0.9}
                  roughness={0.18}
                  transparent={exploded}
                  opacity={exploded ? 0.45 : 1}
                />
              </mesh>
              {/* Top Handles */}
              <mesh position={[-0.36, 1.78, 0]}>
                <boxGeometry args={[0.06, 0.18, 1.55]} />
                <meshStandardMaterial color="#E4E4E7" metalness={0.95} roughness={0.1} />
              </mesh>
              <mesh position={[0.36, 1.78, 0]}>
                <boxGeometry args={[0.06, 0.18, 1.55]} />
                <meshStandardMaterial color="#E4E4E7" metalness={0.95} roughness={0.1} />
              </mesh>
              {/* Status LED */}
              <mesh position={[0, 1.64, 0.83]}>
                <sphereGeometry args={[0.03, 16, 16]} />
                <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.8} />
              </mesh>
            </group>
          </group>
        )}

        {/* Base Telemetry Ring synced to memory usage */}
        <mesh position={[0, -0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.65, 1.69, 64]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={0.65}
            transparent
            opacity={0.55}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      <ContactShadows
        position={[0, -0.35, 0]}
        opacity={theme === 'dark' ? 0.55 : 0.28}
        scale={8}
        blur={2.4}
        far={3}
      />
    </>
  );
}
