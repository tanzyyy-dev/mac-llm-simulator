import { Component, Suspense, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import type { Currency, LandscapePoint, Locale, WorkloadSimulationResult, WorkspaceView } from '@/types';
import { MacProductViewer } from './MacProductViewer';
import { UnifiedMemoryScene } from './UnifiedMemoryScene';
import { InferenceFlowScene } from './InferenceFlowScene';
import { PerformanceLandscape } from './PerformanceLandscape';

interface SceneProps {
  view: Exclude<WorkspaceView, 'charts2d'>;
  simulation: WorkloadSimulationResult;
  landscape: LandscapePoint[];
  onSelectLandscapeConfig: (point: LandscapePoint) => void;
  exploded: boolean;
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
  reducedMotion,
  documentVisible,
  theme,
  locale,
  currency,
  metricScopeModelId,
  onWebGLError,
}: SceneProps) {
  const bg = theme === 'dark' ? '#090C12' : '#EDF0F5';
  const cameraPos: [number, number, number] =
    view === 'mac3d'
      ? [3.1, 2.0, 3.6]
      : view === 'memory3d'
        ? [3.8, 1.5, 4.6]
        : view === 'flow3d'
          ? [0.4, 2.3, 5.8]
          : [4.3, 2.4, 4.9];

  return (
    <SceneErrorBoundary onError={onWebGLError}>
      <Canvas
        shadows="percentage"
        dpr={[1, 1.75]}
        frameloop={documentVisible ? 'always' : 'never'}
        camera={{ position: cameraPos, fov: 38, near: 0.1, far: 50 }}
        gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            onWebGLError();
          });
        }}
        className="h-full w-full"
      >
        <color attach="background" args={[bg]} />
        <ambientLight intensity={theme === 'dark' ? 0.55 : 0.85} />
        <directionalLight
          position={[5, 8, 5]}
          intensity={theme === 'dark' ? 1.4 : 1.7}
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <directionalLight position={[-4, 3, -3]} intensity={0.65} color="#93C5FD" />

        {/* 100% Procedural Studio Environment — Zero external HDRI network calls! */}
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={2.2} position={[0, 5, 2]} scale={[8, 4, 1]} rotation={[Math.PI / 2, 0, 0]} />
          <Lightformer form="rect" intensity={1.1} color="#60A5FA" position={[-5, 2, -2]} scale={[5, 3, 1]} rotation={[0, Math.PI / 2, 0]} />
          <Lightformer form="rect" intensity={1.0} color="#C4B5FD" position={[5, 2, -2]} scale={[5, 3, 1]} rotation={[0, -Math.PI / 2, 0]} />
        </Environment>

        <Suspense fallback={null}>
          {view === 'mac3d' && (
            <MacProductViewer
              simulation={simulation}
              exploded={exploded}
              reducedMotion={reducedMotion}
              theme={theme}
              locale={locale}
            />
          )}
          {view === 'memory3d' && (
            <UnifiedMemoryScene
              simulation={simulation}
              reducedMotion={reducedMotion}
              theme={theme}
              locale={locale}
            />
          )}
          {view === 'flow3d' && (
            <InferenceFlowScene
              simulation={simulation}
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
  );
}
