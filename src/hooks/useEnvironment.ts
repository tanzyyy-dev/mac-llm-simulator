import { useEffect, useState } from 'react';

let cachedSoftwareWebGL: boolean | null = null;

export function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

/**
 * Detects CPU software WebGL rasterizers (e.g., SwiftShader, llvmpipe, headless Linux CI)
 * so Silicon Lab can automatically dial down heavy shadow maps, PMREM cubemap baking, and
 * continuous 60fps loops without degrading visuals on hardware Apple Silicon / discrete GPUs.
 */
export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareWebGL !== null) return cachedSoftwareWebGL;
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    cachedSoftwareWebGL = false;
    return false;
  }
  try {
    const probeHw = document.createElement('canvas');
    const hwGl =
      probeHw.getContext('webgl2', { failIfMajorPerformanceCaveat: true }) ||
      probeHw.getContext('webgl', { failIfMajorPerformanceCaveat: true });
    if (!hwGl) {
      // Hardware-accelerated context refused due to major performance caveat -> software rasterizer
      cachedSoftwareWebGL = true;
      return true;
    }
    const dbg = hwGl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      dbg ? hwGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : hwGl.getParameter(hwGl.RENDERER),
    );
    cachedSoftwareWebGL = /swiftshader|llvmpipe|softpipe|mesa offscreen|basic render driver|software/i.test(
      renderer,
    );
    return cachedSoftwareWebGL;
  } catch {
    cachedSoftwareWebGL = false;
    return false;
  }
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return reduced;
}

export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 1023px)');
    setMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setMobile(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return mobile;
}

export function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onChange = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
  return visible;
}
