import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { detectSoftwareWebGL } from '@/hooks/useEnvironment';
import type { Currency, LandscapePoint, Locale, WorkloadSimulationResult, WorkspaceView } from '@/types';
import type { TelemetrySnapshot } from '@/sim';
import { MacProductViewer, type HardwareViewMode } from './MacProductViewer';
import { UnifiedMemoryScene } from './UnifiedMemoryScene';
import { InferenceFlowScene } from './InferenceFlowScene';
import { PerformanceLandscape } from './PerformanceLandscape';

interface SceneProps {
  view: Exclude<WorkspaceView, 'charts2d'>;
  simulation: WorkloadSimulationResult;
  landscape: LandscapePoint[];
  onSelectLandscapeConfig: (point: LandscapePoint) => void;
  exploded: boolean;
  hardwareViewMode?: HardwareViewMode;
  liveSnapshot?: TelemetrySnapshot | null;
  reducedMotion: boolean;
  documentVisible: boolean;
  theme: 'dark' | 'light';
  locale: Locale;
  currency: Currency;
  metricScopeModelId: string | 'overall';
  onWebGLError: () => void;
}

class SceneErrorBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export default function SiliconWorkspace3D({
  view,
  simulation,
  landscape,
  onSelectLandscapeConfig,
  exploded,
  hardwareViewMode = 'product',
  liveSnapshot = null,
  reducedMotion,
  documentVisible,
  theme,
  locale,
  currency,
  metricScopeModelId,
  onWebGLError,
}: SceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inViewport, setInViewport] = useState(true);
  const softwareWebGL = useMemo(() => detectSoftwareWebGL(), []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry) setInViewport(entry.isIntersecting);
      },
      { rootMargin: '120px', threshold: 0.01 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const bg = theme === 'dark' ? '#0B0F17' : '#F2F4F8';
  const cameraPos: [number, number, number] =
    view === 'mac3d'
      ? [3.65, 2.05, 4.25]
      : view === 'memory3d'
        ? [3.8, 1.5, 4.6]
        : view === 'flow3d'
          ? [0.4, 2.3, 5.8]
          : [4.3, 2.4, 4.9];

  return (
    <div ref={containerRef} className="h-full w-full">
      <SceneErrorBoundary onError={onWebGLError}>
        <Canvas
          shadows={!softwareWebGL}
          dpr={softwareWebGL ? 1 : [1, 2]}
          frameloop={documentVisible && inViewport ? (softwareWebGL ? 'demand' : 'always') : 'never'}
        camera={{ position: cameraPos, fov: 34, near: 0.1, far: 50 }}
        gl={{ antialias: !softwareWebGL, powerPreference: 'high-performance', alpha: false }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            onWebGLError();
          });
        }}
        className="h-full w-full"
      >
        <color attach="background" args={[bg]} />
        <fog attach="fog" args={[bg, 8.5, 19]} />

        {/* Calibrated 3-Point Apple Hardware Studio Lighting */}
        <ambientLight intensity={softwareWebGL ? (theme === 'dark' ? 0.95 : 1.45) : (theme === 'dark' ? 0.55 : 1.18)} />
        <directionalLight
          position={[4.5, 7.5, 5.5]}
          intensity={theme === 'dark' ? 1.65 : 1.9}
          castShadow={!softwareWebGL}
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-5, 3.5, -2.5]} intensity={0.95} color="#DBEAFE" />
        <directionalLight position={[0, 2.5, -6]} intensity={0.7} color="#E0E7FF" />

        {/* 100% Procedural Multi-Softbox Studio Environment (Hardware GPU only; skipped on CPU SwiftShader) */}
        {!softwareWebGL && (
        <Environment resolution={256} frames={1}>
          {/* Broad Overhead Softbox */}
          <Lightformer
            form="rect"
            intensity={2.8}
            color="#FFFFFF"
            position={[0, 6, 1.5]}
            scale={[9, 5, 1]}
            rotation={[Math.PI / 2, 0, 0]}
          />
          {/* Left Metallic Bevel Strip Highlight */}
          <Lightformer
            form="rect"
            intensity={2.0}
            color="#E0F2FE"
            position={[-6, 2.5, 1]}
            scale={[5, 3.5, 1]}
            rotation={[0, Math.PI / 2, 0]}
          />
          {/* Right Neutral Fill Softbox */}
          <Lightformer
            form="rect"
            intensity={1.5}
            color="#F1F5F9"
            position={[6, 2, -1]}
            scale={[5, 3.5, 1]}
            rotation={[0, -Math.PI / 2, 0]}
          />
          {/* Front Rim Kicker */}
          <Lightformer
            form="ring"
            intensity={1.1}
            color="#93C5FD"
            position={[0, 1.5, 6]}
            scale={[4, 4, 1]}
          />
        </Environment>
        )}

        <Suspense fallback={null}>
          {view === 'mac3d' && (
            <MacProductViewer
              simulation={simulation}
              exploded={exploded}
              hardwareViewMode={hardwareViewMode}
              liveSnapshot={liveSnapshot}
              reducedMotion={reducedMotion}
              theme={theme}
              locale={locale}
            />
          )}
          {view === 'memory3d' && (
            <UnifiedMemoryScene
              simulation={simulation}
              liveSnapshot={liveSnapshot}
              reducedMotion={reducedMotion}
              theme={theme}
              locale={locale}
            />
          )}
          {view === 'flow3d' && (
            <InferenceFlowScene
              simulation={simulation}
              liveSnapshot={liveSnapshot}
              reducedMotion={reducedMotion}
              theme={theme}
              locale={locale}
            />
          )}
          {view === 'landscape3d' && (
            <PerformanceLandscape
              landscape={landscape}
              selectedConfigId={simulation.config.id}
              onSelectConfig={onSelectLandscapeConfig}
              currency={currency}
              locale={locale}
              theme={theme}
              reducedMotion={reducedMotion}
              metricScopeModelId={metricScopeModelId}
            />
          )}
        </Suspense>
      </Canvas>
    </SceneErrorBoundary>
    </div>
  );
}
