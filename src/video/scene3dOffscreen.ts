import * as THREE from 'three';
import gsap from 'gsap';
import type { MacFamily, SocSpec } from '@/schemas';
import type { TelemetrySnapshot } from '@/sim';
import type { VideoAspectRatio, VideoBackgroundStyle, VideoCameraMotion } from './types';
import { tempToThermalColor } from '@/scene/thermalColors';

interface BuiltMacRig {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshStandardMaterial;
  screenBarMesh: THREE.Mesh | null;
  screenBarMat: THREE.MeshStandardMaterial | null;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function createBeveledBlock(w: number, h: number, d: number, radius: number, bevel = 0.03): THREE.BufferGeometry {
  const shape = createRoundedRectShape(w - bevel * 2, d - bevel * 2, Math.max(0.01, radius - bevel));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 10,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

function buildMacHardwareRig(macFamily: MacFamily): BuiltMacRig {
  const group = new THREE.Group();
  const isPro = macFamily.formFactor === 'macbook-pro';
  const isAir = macFamily.formFactor === 'macbook-air';
  const isStudio = macFamily.formFactor === 'mac-studio';
  const isMini = macFamily.formFactor === 'mac-mini';
  const isImac = macFamily.formFactor === 'imac';
  const isMacPro = macFamily.formFactor === 'mac-pro';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isPro ? '#3D434F' : '#D5DBE5',
    metalness: 0.86,
    roughness: isPro ? 0.28 : 0.2,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#11141B', roughness: 0.55, metalness: 0.35 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: '#10B981',
    emissive: '#10B981',
    emissiveIntensity: 2.2,
  });

  let screenBarMesh: THREE.Mesh | null = null;
  let screenBarMat: THREE.MeshStandardMaterial | null = null;

  if (isAir || isPro) {
    const w = (macFamily.displaySizeInches ?? 14) > 15 ? 2.3 : 2.05;
    const d = (macFamily.displaySizeInches ?? 14) > 15 ? 1.54 : 1.4;
    const h = isAir ? 0.07 : 0.11;

    const base = new THREE.Mesh(createBeveledBlock(w, h, d, 0.09, 0.018), bodyMat);
    group.add(base);

    const kbd = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.012, d * 0.44), darkMat);
    kbd.position.set(0, h / 2 + 0.005, -d * 0.1);
    group.add(kbd);

    const trackpad = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.34, 0.008, d * 0.3),
      new THREE.MeshStandardMaterial({ color: isPro ? '#2E333D' : '#BFC6D1', metalness: 0.6, roughness: 0.25 }),
    );
    trackpad.position.set(0, h / 2 + 0.004, d * 0.28);
    group.add(trackpad);

    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, h / 2 + 0.01, -d / 2 + 0.04);
    lidGroup.rotation.x = -0.22;

    const lidH = (macFamily.displaySizeInches ?? 14) > 15 ? 1.42 : 1.28;
    const lid = new THREE.Mesh(createBeveledBlock(w, lidH, 0.04, 0.07, 0.012), bodyMat);
    lid.position.set(0, lidH / 2, -0.02);
    lidGroup.add(lid);

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, lidH - 0.06, 0.01), darkMat);
    bezel.position.set(0, lidH / 2, 0.003);
    lidGroup.add(bezel);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.14, lidH - 0.14),
      new THREE.MeshStandardMaterial({ color: '#0B162C', emissive: '#1D4ED8', emissiveIntensity: 0.35 }),
    );
    screen.position.set(0, lidH / 2, 0.01);
    lidGroup.add(screen);

    screenBarMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#38BDF8',
      emissiveIntensity: 1.4,
    });
    screenBarMesh = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.65, 0.065), screenBarMat);
    screenBarMesh.position.set(0, lidH * 0.34, 0.014);
    lidGroup.add(screenBarMesh);

    group.add(lidGroup);
  } else if (isStudio || isMini) {
    const size = isStudio ? 1.72 : 1.32;
    const height = isStudio ? 0.84 : 0.52;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.43, size * 0.41, 0.09, 36), darkMat);
    foot.position.set(0, -0.02, 0);
    group.add(foot);

    const chassis = new THREE.Mesh(createBeveledBlock(size, height, size, 0.24, 0.06), bodyMat);
    chassis.position.set(0, height / 2 + 0.02, 0);
    group.add(chassis);

    // Front USB-C / SDXC + pinpoint status LED
    for (const x of [-0.36, -0.22]) {
      const port = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.02), darkMat);
      port.position.set(x, 0.18, size / 2 + 0.004);
      group.add(port);
    }
    if (isStudio) {
      const sd = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.022, 0.02), darkMat);
      sd.position.set(0.02, 0.18, size / 2 + 0.004);
      group.add(sd);
    }
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), ledMat);
    led.position.set(size * 0.32, 0.16, size / 2 + 0.008);
    group.add(led);
  } else if (isImac) {
    const standFoot = new THREE.Mesh(createBeveledBlock(0.74, 0.035, 0.6, 0.08, 0.01), bodyMat);
    standFoot.position.set(0, 0.02, 0.05);
    group.add(standFoot);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, 0.04), bodyMat);
    stem.position.set(0, 0.48, -0.18);
    group.add(stem);
    const panel = new THREE.Mesh(
      createBeveledBlock(2.2, 1.48, 0.06, 0.08, 0.015),
      new THREE.MeshStandardMaterial({ color: '#2563EB', metalness: 0.65, roughness: 0.24 }),
    );
    panel.position.set(0, 1.02, -0.02);
    group.add(panel);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.04, 1.12),
      new THREE.MeshStandardMaterial({ color: '#0B162C', emissive: '#1D4ED8', emissiveIntensity: 0.35 }),
    );
    screen.position.set(0, 1.12, 0.015);
    group.add(screen);
  } else if (isMacPro) {
    const tower = new THREE.Mesh(createBeveledBlock(0.92, 1.5, 1.48, 0.12, 0.04), bodyMat);
    tower.position.set(0, 0.78, 0);
    group.add(tower);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.16, 0.02), darkMat);
    grille.position.set(0, 0.78, 0.75);
    group.add(grille);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), ledMat);
    led.position.set(0, 1.44, 0.755);
    group.add(led);
  }

  return { group, bodyMat, ledMat, screenBarMesh, screenBarMat };
}

/**
 * Deterministic standalone Three.js + GSAP offscreen 3D studio renderer for Video Studio.
 * Works completely independently from R3F, seeks via GSAP `timeline.time(t)`,
 * and cleans up all WebGL/GPU memory via `.dispose()`.
 */
export class OffscreenVideo3DStage {
  public readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rigA: BuiltMacRig;
  private rigB: BuiltMacRig | null = null;
  private camState = { x: 0, y: 2.1, z: 5.4, rotY: 0.22 };
  private gsapTimeline: gsap.core.Timeline;
  private disposed = false;
  private isVertical = false;

  constructor(opts: {
    width: number;
    height: number;
    aspectRatio: VideoAspectRatio;
    durationSec: number;
    cameraMotion: VideoCameraMotion;
    background: VideoBackgroundStyle;
    macFamilyA: MacFamily;
    socA: SocSpec;
    macFamilyB?: MacFamily | null;
    socB?: SocSpec | null;
  }) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = opts.width;
    this.canvas.height = opts.height;
    this.isVertical = opts.aspectRatio === '9:16';

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, opts.width / Math.max(1, opts.height), 0.1, 40);

    // 3-Point Studio Hardware Lighting
    const ambient = new THREE.AmbientLight(
      opts.background === 'silver_gallery' ? 0xffffff : 0xdbeafe,
      opts.background === 'silver_gallery' ? 1.45 : 0.95,
    );
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(4.5, 7, 5.5);
    const rimL = new THREE.DirectionalLight(0x93c5fd, 1.35);
    rimL.position.set(-5.5, 3.2, -2);
    const rimR = new THREE.DirectionalLight(0xa5f3fc, 1.0);
    rimR.position.set(5, 2.5, -4.5);
    this.scene.add(ambient, key, rimL, rimR);

    // Subtle reflective studio floor disc
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(7.5, 48),
      new THREE.MeshStandardMaterial({
        color:
          opts.background === 'silver_gallery'
            ? '#E5E9F0'
            : opts.background === 'graphite_lab'
              ? '#111622'
              : '#0A0F1A',
        roughness: 0.85,
        metalness: 0.15,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.14;
    this.scene.add(floor);

    this.rigA = buildMacHardwareRig(opts.macFamilyA);
    this.scene.add(this.rigA.group);

    if (opts.macFamilyB) {
      this.rigB = buildMacHardwareRig(opts.macFamilyB);
      this.scene.add(this.rigB.group);
      if (opts.aspectRatio === '9:16') {
        // Vertical Shorts staging: side-by-side compact pair well inside 9:16 margins
        this.rigA.group.position.set(-0.98, 0.15, 0);
        this.rigB.group.position.set(0.98, 0.15, 0);
        this.rigA.group.scale.setScalar(0.58);
        this.rigB.group.scale.setScalar(0.58);
      } else {
        this.rigA.group.position.set(-1.68, 0, 0);
        this.rigB.group.position.set(1.68, 0, 0);
        this.rigA.group.scale.setScalar(0.92);
        this.rigB.group.scale.setScalar(0.92);
      }
    } else {
      this.rigA.group.position.set(0, 0, 0);
      this.rigA.group.scale.setScalar(1.08);
    }

    // Build deterministic paused GSAP camera choreography timeline (seekable to any t!)
    const baseZ = opts.macFamilyB ? (opts.aspectRatio === '9:16' ? 9.4 : 6.4) : 4.7;
    const baseY = opts.aspectRatio === '9:16' ? 1.5 : 2.15;
    this.camState = { x: 0, y: baseY, z: baseZ, rotY: -0.35 };

    const tl = gsap.timeline({ paused: true });
    if (opts.cameraMotion === 'static') {
      tl.to(this.camState, { x: 0, y: baseY, z: baseZ, rotY: 0.25, duration: opts.durationSec });
    } else {
      const amp = opts.cameraMotion === 'dynamic' ? 1 : 0.45;
      const d = opts.durationSec;
      tl.to(this.camState, { x: -0.6 * amp, y: baseY + 0.3 * amp, z: baseZ - 0.55 * amp, rotY: 0.35 * amp, duration: d * 0.22, ease: 'power2.inOut' })
        .to(this.camState, { x: 0.45 * amp, y: baseY - 0.1 * amp, z: baseZ + 0.15 * amp, rotY: -0.22 * amp, duration: d * 0.42, ease: 'sine.inOut' })
        .to(this.camState, { x: -0.35 * amp, y: baseY + 0.2 * amp, z: baseZ - 0.35 * amp, rotY: 0.28 * amp, duration: d * 0.22, ease: 'power1.inOut' })
        .to(this.camState, { x: 0, y: baseY + 0.15 * amp, z: baseZ + 0.2 * amp, rotY: 0.15 * amp, duration: d * 0.14, ease: 'power2.out' });
    }
    this.gsapTimeline = tl;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setSize(opts.width, opts.height, false);
      this.renderer.setPixelRatio(1);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.15;
    } catch {
      this.renderer = null;
    }
  }

  public get hasWebGL(): boolean {
    return this.renderer !== null;
  }

  public renderAtTime(
    videoSec: number,
    snapA: TelemetrySnapshot,
    snapB: TelemetrySnapshot | null,
    thermalHighlight: boolean,
    shiftUp = false,
  ): void {
    if (this.disposed || !this.renderer) return;

    this.gsapTimeline.time(videoSec);
    this.camera.position.set(this.camState.x, this.camState.y, this.camState.z);
    // Shift lookAt target down when cards occupy lower two-thirds so 3D Macs stay centered in upper window with zero distortion
    const lookY = shiftUp ? (this.isVertical ? -1.45 : -0.78) : 0.32;
    this.camera.lookAt(0, lookY, 0);

    this.rigA.group.rotation.y = this.camState.rotY + 0.26;
    this.updateRigTelemetry(this.rigA, snapA, thermalHighlight);

    if (this.rigB && snapB) {
      this.rigB.group.rotation.y = this.camState.rotY - 0.26;
      this.updateRigTelemetry(this.rigB, snapB, thermalHighlight);
    }

    this.renderer.render(this.scene, this.camera);
  }

  private updateRigTelemetry(rig: BuiltMacRig, snap: TelemetrySnapshot, thermalHighlight: boolean): void {
    const tempColor = tempToThermalColor(snap.temperatureC ?? 42);
    const statusColor =
      snap.phase === 'oom_failed' || snap.status === 'insufficient_memory'
        ? '#EF4444'
        : snap.phase === 'completed'
          ? '#10B981'
          : '#38BDF8';
    rig.ledMat.color.set(statusColor);
    rig.ledMat.emissive.set(statusColor);

    if (thermalHighlight) {
      rig.bodyMat.emissive.set(tempColor);
      rig.bodyMat.emissiveIntensity = 0.26;
    } else {
      rig.bodyMat.emissive.set('#000000');
      rig.bodyMat.emissiveIntensity = 0;
    }

    if (rig.screenBarMesh && rig.screenBarMat) {
      rig.screenBarMesh.scale.x = Math.max(0.04, snap.taskProgress);
      rig.screenBarMat.color.set(statusColor);
      rig.screenBarMat.emissive.set(statusColor);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.gsapTimeline.kill();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer = null;
    }
  }
}
