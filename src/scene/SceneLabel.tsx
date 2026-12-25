import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface SceneLabelProps {
  position: [number, number, number];
  center?: boolean;
  children: ReactNode;
}

/**
 * React 19-safe 3D-to-2D projected HTML label overlay.
 * Avoids Drei <Html>'s unguarded target.removeChild(el) and synchronous unmount race
 * when switching between Standard Mode and Expert Mode canvases.
 */
export function SceneLabel({ position, center = true, children }: SceneLabelProps) {
  const { gl, camera, size } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const worldVec = useMemo(() => new THREE.Vector3(), []);
  const el = useMemo(() => {
    const div = document.createElement('div');
    div.style.position = 'absolute';
    div.style.top = '0';
    div.style.left = '0';
    div.style.pointerEvents = 'none';
    div.style.willChange = 'transform';
    div.style.zIndex = '10';
    return div;
  }, []);
  const rootRef = useRef<Root | null>(null);

  useLayoutEffect(() => {
    const container = gl.domElement.parentElement;
    if (!container) return;
    if (getComputedStyle(container).position === 'static') {
      container.style.position = 'relative';
    }
    container.appendChild(el);
    const root = createRoot(el);
    rootRef.current = root;

    return () => {
      if (el.parentNode) {
        el.parentNode.removeChild(el);
      }
      rootRef.current = null;
      queueMicrotask(() => {
        try {
          root.unmount();
        } catch {
          // Ignore unmount race if DOM subtree was already disposed
        }
      });
    };
  }, [gl, el]);

  useEffect(() => {
    if (!rootRef.current) return;
    rootRef.current.render(
      <div
        style={{
          transform: center ? 'translate(-50%, -50%)' : 'none',
          pointerEvents: 'none',
        }}
      >
        {children}
      </div>,
    );
  }, [children, center]);

  useFrame(() => {
    const obj = groupRef.current;
    if (!obj) return;
    obj.updateWorldMatrix(true, false);
    worldVec.setFromMatrixPosition(obj.matrixWorld).project(camera);

    const visible = worldVec.z >= -1 && worldVec.z <= 1;
    el.style.display = visible ? 'block' : 'none';
    if (!visible) return;

    const x = (worldVec.x * 0.5 + 0.5) * size.width;
    const y = (-worldVec.y * 0.5 + 0.5) * size.height;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  });

  return <group ref={groupRef} position={position} />;
}
