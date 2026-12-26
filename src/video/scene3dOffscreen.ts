import * as THREE from 'three';
import gsap from 'gsap';
import { detectSoftwareWebGL } from '@/hooks/useEnvironment';
import type { MacFamily, SocSpec } from '@/schemas';
import type { TelemetrySnapshot } from '@/sim';
import type {
  InsideMachineFocus,
  VideoAspectRatio,
  VideoBackgroundStyle,
  VideoCameraMotion,
  VideoSceneKind,
  VideoStoryboard,
} from './types';
import { tempToThermalColor } from '@/scene/thermalColors';

interface BuiltMacRig {
  group: THREE.Group;
  shellMats: THREE.MeshPhysicalMaterial[];
  shellBaseColors: THREE.Color[];
  ledMat: THREE.MeshStandardMaterial;
  screenBarMesh: THREE.Mesh | null;
  screenBarMat: THREE.MeshStandardMaterial | null;
  internalGroup: THREE.Group;
  dieMat: THREE.MeshStandardMaterial;
  dramMats: THREE.MeshStandardMaterial[];
  ssdMat: THREE.MeshStandardMaterial;
  heatpipeMat: THREE.MeshStandardMaterial;
  fans: THREE.Group[];
  airflowGroup: THREE.Group;
  airflowMeshes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; phase: number; isIntake: boolean; x: number }>;
  hasFan: boolean;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const cr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001);
  s.moveTo(x + cr, y);
  s.lineTo(x + w - cr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + cr);
  s.lineTo(x + w, y + h - cr);
  s.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
  s.lineTo(x + cr, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - cr);
  s.lineTo(x, y + cr);
  s.quadraticCurveTo(x, y, x + cr, y);
  return s;
}

function createBeveledBlock(
  w: number,
  h: number,
  d: number,
  radius: number,
  bevel = 0.028,
): THREE.BufferGeometry {
  const safeBevel = Math.min(bevel, h * 0.35, w * 0.15, d * 0.15);
  const shape = createRoundedRectShape(
    w - safeBevel * 2,
    d - safeBevel * 2,
    Math.max(0.01, radius - safeBevel),
  );
  const softWebGL = detectSoftwareWebGL();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.014, h - safeBevel * 2),
    bevelEnabled: true,
    bevelThickness: safeBevel,
    bevelSize: safeBevel,
    bevelSegments: softWebGL ? 2 : 5,
    curveSegments: softWebGL ? 6 : 14,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

/**
 * Creates a crisp procedural Apple-style dark obsidian display texture with subtle
 * wallpaper depth & studio IDE chrome (zero flat neon blue rectangles!).
 */
function createMacDisplayTexture(isPro: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d')!;

  // Deep refined obsidian-slate wallpaper gradient
  const grad = ctx.createLinearGradient(0, 0, 512, 320);
  if (isPro) {
    grad.addColorStop(0, '#070B14');
    grad.addColorStop(0.5, '#0D172A');
    grad.addColorStop(1, '#111827');
  } else {
    grad.addColorStop(0, '#09111F');
    grad.addColorStop(0.55, '#10203A');
    grad.addColorStop(1, '#0A1324');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  // Subtle flowing studio light ribbon across wallpaper
  const glow = ctx.createRadialGradient(340, 110, 12, 340, 110, 210);
  glow.addColorStop(0, isPro ? 'rgba(99, 102, 241, 0.35)' : 'rgba(56, 189, 248, 0.32)');
  glow.addColorStop(0.55, 'rgba(30, 64, 175, 0.12)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 320);

  // Minimal macOS menu bar & centered camera notch silhouette
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillStyle = '#05070B';
  ctx.fillRect(222, 0, 68, 16);

  // Clean subtle terminal/IDE window preview inside screen
  ctx.fillStyle = 'rgba(8, 12, 22, 0.86)';
  ctx.fillRect(46, 44, 420, 224);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(46, 44, 420, 224);

  // Simulated syntax-colored code lines
  const widths = [190, 280, 240, 145, 310, 220, 265, 175];
  const colors = ['#38BDF8', '#94A3B8', '#A78BFA', '#34D399', '#CBD5E1', '#60A5FA', '#94A3B8', '#38BDF8'];
  widths.forEach((w, idx) => {
    ctx.fillStyle = colors[idx % colors.length]!;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(68 + (idx % 3 === 1 ? 18 : 0), 74 + idx * 20, w, 6);
  });
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an authentic multi-softbox studio environment map offline via PMREMGenerator.
 * Gives brushed anodized aluminum & glass surfaces true Apple product-photography highlights.
 */
function createStudioEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  isLight: boolean,
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(isLight ? '#DDE3EC' : '#080C15');

  const addSoftbox = (
    color: string,
    w: number,
    h: number,
    pos: [number, number, number],
    rot: [number, number, number],
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    );
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    envScene.add(mesh);
  };

  // Broad overhead studio cyclorama softbox (creates crisp top-surface aluminum sheen)
  addSoftbox('#FFFFFF', 14, 7, [0, 7, 1.5], [Math.PI / 2, 0, 0]);
  // Left bevel rim strip (cool white-silver specular edge)
  addSoftbox('#E2F1FF', 8, 4.5, [-7, 2.8, 1.8], [0, Math.PI / 2.2, 0]);
  // Right fill strip (warm neutral studio balance)
  addSoftbox('#F4F6FA', 8, 4.5, [7, 2.4, -0.5], [0, -Math.PI / 2.2, 0]);
  // Front low kicker strip (catches chamfers, ports, and Mac Studio rounded edge)
  addSoftbox('#CFE3FF', 10, 2.0, [0, 1.2, 7.5], [0, Math.PI, 0]);
  // Rear rim kicker (separates silhouette from dark obsidian studio backdrop)
  addSoftbox('#A5D8FF', 12, 2.8, [0, 3.8, -7.2], [0, 0, 0]);

  const rt = pmrem.fromScene(envScene, 0.04);
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();
  return rt;
}

function buildInternalCore(
  macFamily: MacFamily,
  soc: SocSpec,
  scale = 1,
): {
  internalGroup: THREE.Group;
  dieMat: THREE.MeshStandardMaterial;
  dramMats: THREE.MeshStandardMaterial[];
  ssdMat: THREE.MeshStandardMaterial;
  heatpipeMat: THREE.MeshStandardMaterial;
  fans: THREE.Group[];
  airflowGroup: THREE.Group;
  airflowMeshes: BuiltMacRig['airflowMeshes'];
} {
  const internalGroup = new THREE.Group();
  internalGroup.scale.setScalar(scale);

  const isUltra = soc.tier === 'ultra';
  const isMax = soc.tier === 'max';
  const hasFan = macFamily.hasFan;
  const dualFan =
    macFamily.cooling === 'dual-fan' || macFamily.cooling === 'workstation-active';

  // Matte-black multi-layer PCB
  const pcb = new THREE.Mesh(
    createBeveledBlock(1.42, 0.032, 0.92, 0.04, 0.008),
    new THREE.MeshStandardMaterial({ color: '#0C121D', metalness: 0.4, roughness: 0.55 }),
  );
  internalGroup.add(pcb);

  // Subtle gold PCB bus traces
  const traceMat = new THREE.MeshStandardMaterial({
    color: '#94A3B8',
    metalness: 0.9,
    roughness: 0.25,
  });
  for (const z of [-0.28, 0.28]) {
    const trace = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.004, 0.012), traceMat);
    trace.position.set(0, 0.018, z);
    internalGroup.add(trace);
  }

  // Apple Silicon Interposer Substrate
  const interposer = new THREE.Mesh(
    createBeveledBlock(isUltra ? 0.62 : 0.44, 0.026, isUltra ? 0.58 : 0.4, 0.02, 0.006),
    new THREE.MeshStandardMaterial({ color: '#1B2434', metalness: 0.72, roughness: 0.26 }),
  );
  interposer.position.set(0, 0.028, 0);
  internalGroup.add(interposer);

  // Glowing Silicon Die Core (driven live by GPU utilization & die temperature!)
  const dieMat = new THREE.MeshStandardMaterial({
    color: '#0D1729',
    emissive: '#38BDF8',
    emissiveIntensity: 0.9,
    metalness: 0.94,
    roughness: 0.14,
  });
  const die = new THREE.Mesh(
    createBeveledBlock(isUltra ? 0.36 : isMax ? 0.32 : 0.24, 0.02, isUltra ? 0.34 : isMax ? 0.26 : 0.2, 0.014, 0.004),
    dieMat,
  );
  die.position.set(0, 0.048, 0);
  internalGroup.add(die);

  // Surrounding LPDDR5X Unified Memory Packages
  const dramMats: THREE.MeshStandardMaterial[] = [];
  const dramCount = isUltra ? 8 : isMax ? 4 : soc.tier === 'pro' ? 4 : 2;
  for (let i = 0; i < dramCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2) - (Math.ceil(dramCount / 2) - 1) / 2;
    const dMat = new THREE.MeshStandardMaterial({
      color: '#1E3A5F',
      emissive: '#3B82F6',
      emissiveIntensity: 0.6,
      metalness: 0.75,
      roughness: 0.22,
    });
    dramMats.push(dMat);
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.022, 0.095), dMat);
    chip.position.set(side * (isUltra ? 0.38 : 0.28), 0.04, row * 0.125);
    internalGroup.add(chip);
  }

  // NVMe NAND Flash Modules (illuminates amber on SSD swap / cyan on model weight read)
  const ssdMat = new THREE.MeshStandardMaterial({
    color: '#1F242D',
    emissive: '#000000',
    emissiveIntensity: 0,
    metalness: 0.6,
    roughness: 0.32,
  });
  const ssd1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.15), ssdMat);
  ssd1.position.set(0.52, 0.028, 0.22);
  const ssd2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.15), ssdMat);
  ssd2.position.set(0.52, 0.028, -0.22);
  internalGroup.add(ssd1, ssd2);

  // Copper / Vapor-Chamber Heatpipes + Heatsink Fins (or passive graphite spreader on Air)
  const heatpipeMat = new THREE.MeshStandardMaterial({
    color: hasFan ? '#B8734A' : '#334155',
    emissive: '#000000',
    emissiveIntensity: 0,
    metalness: 0.9,
    roughness: 0.24,
  });
  if (hasFan) {
    for (const z of [-0.08, 0.08]) {
      const pipe = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.016, 0.042), heatpipeMat);
      pipe.position.set(0, 0.068, z);
      internalGroup.add(pipe);
    }
  } else {
    // MacBook Air passive aluminum/graphite spreader sheet
    const spreader = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.01, 0.54), heatpipeMat);
    spreader.position.set(0, 0.062, 0);
    internalGroup.add(spreader);
  }

  // Turbine Blower Fans (strictly active cooling Macs ONLY!)
  const fans: THREE.Group[] = [];
  if (hasFan) {
    const xs = dualFan ? [-0.52, 0.52] : [-0.48];
    const housingMat = new THREE.MeshStandardMaterial({ color: '#1F2530', metalness: 0.8, roughness: 0.32 });
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', metalness: 0.88, roughness: 0.2 });
    for (const fx of xs) {
      const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.044, 28), housingMat);
      shroud.position.set(fx, 0.056, -0.02);
      internalGroup.add(shroud);

      const rotor = new THREE.Group();
      rotor.position.set(fx, 0.08, -0.02);
      for (let b = 0; b < 9; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.008, 0.02), bladeMat);
        blade.rotation.y = (b * Math.PI) / 9;
        rotor.add(blade);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.016, 16), bladeMat);
      rotor.add(hub);
      internalGroup.add(rotor);
      fans.push(rotor);
    }
  }

  // Directional Airflow Ribbons (shown only in X-Ray / Airflow / Thermal inside views)
  const airflowGroup = new THREE.Group();
  airflowGroup.visible = false;
  const airflowMeshes: BuiltMacRig['airflowMeshes'] = [];
  for (let i = 0; i < 6; i++) {
    const isIntake = i % 2 === 0;
    const mat = new THREE.MeshStandardMaterial({
      color: isIntake ? '#38BDF8' : '#F59E0B',
      emissive: isIntake ? '#0EA5E9' : '#F59E0B',
      emissiveIntensity: 1.5,
      transparent: true,
      opacity: 0.82,
    });
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.14, 4, 8), mat);
    mesh.rotation.x = Math.PI / 2;
    airflowGroup.add(mesh);
    airflowMeshes.push({
      mesh,
      mat,
      phase: i / 6,
      isIntake,
      x: (i - 2.5) * 0.22,
    });
  }
  internalGroup.add(airflowGroup);

  internalGroup.visible = false;
  return { internalGroup, dieMat, dramMats, ssdMat, heatpipeMat, fans, airflowGroup, airflowMeshes };
}

function buildMacHardwareRig(macFamily: MacFamily, soc: SocSpec): BuiltMacRig {
  const group = new THREE.Group();
  const isPro = macFamily.formFactor === 'macbook-pro';
  const isAir = macFamily.formFactor === 'macbook-air';
  const isStudio = macFamily.formFactor === 'mac-studio';
  const isMini = macFamily.formFactor === 'mac-mini';
  const isImac = macFamily.formFactor === 'imac';
  const isMacPro = macFamily.formFactor === 'mac-pro';

  const baseColorHex = isPro ? '#2E343F' : '#DCE2EC';
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: baseColorHex,
    metalness: isPro ? 0.9 : 0.88,
    roughness: isPro ? 0.24 : 0.17,
    clearcoat: 0.35,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.35,
  });
  const shellMats: THREE.MeshPhysicalMaterial[] = [bodyMat];
  const shellBaseColors: THREE.Color[] = [new THREE.Color(baseColorHex)];

  const darkMat = new THREE.MeshStandardMaterial({ color: '#0F1218', roughness: 0.52, metalness: 0.35 });
  const keyMat = new THREE.MeshStandardMaterial({ color: '#151820', roughness: 0.58, metalness: 0.18 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: '#0A0C10', roughness: 0.88, metalness: 0.05 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: '#10B981',
    emissive: '#10B981',
    emissiveIntensity: 2.2,
  });

  let screenBarMesh: THREE.Mesh | null = null;
  let screenBarMat: THREE.MeshStandardMaterial | null = null;

  const core = buildInternalCore(
    macFamily,
    soc,
    isStudio ? 1.04 : isMini ? 0.76 : 1.02,
  );

  if (isAir || isPro) {
    const isLarge = (macFamily.displaySizeInches ?? 14) > 15;
    const w = isLarge ? 2.38 : 2.12;
    const d = isLarge ? 1.58 : 1.44;
    const h = isAir ? 0.062 : 0.104;

    // 4 Machined Rubber Feet
    for (const fx of [-w * 0.38, w * 0.38]) {
      for (const fz of [-d * 0.36, d * 0.36]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.016, 18), rubberMat);
        foot.position.set(fx, -h / 2 - 0.006, fz);
        group.add(foot);
      }
    }

    // Precision Unibody Base Enclosure
    const base = new THREE.Mesh(createBeveledBlock(w, h, d, isAir ? 0.08 : 0.095, isAir ? 0.016 : 0.026), bodyMat);
    group.add(base);

    // Front Thumb Scoop Notch
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.014, 0.032), darkMat);
    scoop.position.set(0, h / 2 - 0.002, d / 2 - 0.008);
    group.add(scoop);

    // Left / Right I/O Ports (MagSafe + Thunderbolt + HDMI/SDXC on Pro)
    for (const pz of [-0.26, -0.1, 0.05]) {
      const port = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.078), darkMat);
      port.position.set(-w / 2 - 0.002, 0, pz);
      group.add(port);
    }
    if (isPro) {
      const hdmi = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.026, 0.12), darkMat);
      hdmi.position.set(w / 2 + 0.002, 0, -0.16);
      const sd = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, 0.18), darkMat);
      sd.position.set(w / 2 + 0.002, 0, 0.04);
      group.add(hdmi, sd);
    }

    // Recessed Keyboard Well + Individual Key Rows
    const kbdWellW = w * 0.74;
    const kbdWellD = d * 0.43;
    const kbdWell = new THREE.Mesh(new THREE.BoxGeometry(kbdWellW, 0.008, kbdWellD), darkMat);
    kbdWell.position.set(0, h / 2 + 0.003, -d * 0.11);
    group.add(kbdWell);

    const rows = 5;
    const cols = 12;
    const stepX = (kbdWellW - 0.08) / cols;
    const stepZ = (kbdWellD - 0.06) / rows;
    const keyGeo = new THREE.BoxGeometry(stepX * 0.8, 0.007, stepZ * 0.76);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === rows - 1 && c >= 4 && c <= 7) continue;
        const k = new THREE.Mesh(keyGeo, keyMat);
        k.position.set(
          -kbdWellW / 2 + 0.04 + stepX * (c + 0.5),
          h / 2 + 0.008,
          -d * 0.11 - kbdWellD / 2 + 0.03 + stepZ * (r + 0.5),
        );
        group.add(k);
      }
    }
    const spacebar = new THREE.Mesh(
      new THREE.BoxGeometry(stepX * 3.8, 0.007, stepZ * 0.76),
      keyMat,
    );
    spacebar.position.set(0, h / 2 + 0.008, -d * 0.11 + kbdWellD / 2 - 0.03 - stepZ * 0.5);
    group.add(spacebar);

    // Side Speaker Grilles (MacBook Pro signature)
    if (isPro) {
      const grilleMat = new THREE.MeshStandardMaterial({ color: '#1F242D', roughness: 0.7, metalness: 0.45 });
      for (const sx of [-w * 0.43, w * 0.43]) {
        const grille = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.004, kbdWellD * 0.92), grilleMat);
        grille.position.set(sx, h / 2 + 0.002, -d * 0.11);
        group.add(grille);
      }
    }

    // Glass Force Touch Trackpad
    const trackpad = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.36, 0.006, d * 0.31),
      new THREE.MeshPhysicalMaterial({
        color: isPro ? '#272C35' : '#C8CFD9',
        metalness: 0.7,
        roughness: 0.14,
        clearcoat: 0.75,
      }),
    );
    trackpad.position.set(0, h / 2 + 0.003, d * 0.28);
    group.add(trackpad);

    // Dark Cylindrical Clutch Hinge Bar
    const hinge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, w * 0.72, 16),
      darkMat,
    );
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(0, h / 2 + 0.018, -d / 2 + 0.045);
    group.add(hinge);

    // Precision Tapered Display Lid Assembly
    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, h / 2 + 0.02, -d / 2 + 0.04);
    lidGroup.rotation.x = -0.21;

    const lidH = isLarge ? 1.48 : 1.32;
    const lid = new THREE.Mesh(createBeveledBlock(w, lidH, 0.034, 0.065, 0.01), bodyMat);
    lid.position.set(0, lidH / 2, -0.018);
    lidGroup.add(lid);

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, lidH - 0.04, 0.008), darkMat);
    bezel.position.set(0, lidH / 2, 0.002);
    lidGroup.add(bezel);

    // Crisp Dark Wallpaper + IDE Screen Texture
    const screenTex = createMacDisplayTexture(isPro);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.11, lidH - 0.11),
      new THREE.MeshStandardMaterial({
        map: screenTex,
        emissiveMap: screenTex,
        emissive: '#FFFFFF',
        emissiveIntensity: 0.65,
        roughness: 0.12,
        metalness: 0.15,
      }),
    );
    screen.position.set(0, lidH / 2, 0.008);
    lidGroup.add(screen);

    screenBarMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#38BDF8',
      emissiveIntensity: 1.5,
    });
    screenBarMesh = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.56, 0.036), screenBarMat);
    screenBarMesh.position.set(0, lidH * 0.2, 0.012);
    lidGroup.add(screenBarMesh);

    group.add(lidGroup);

    // Place internal logic board & cooling inside the base enclosure
    core.internalGroup.position.set(0, 0.01, -0.04);
    group.add(core.internalGroup);
  } else if (isStudio || isMini) {
    const size = isStudio ? 1.72 : 1.28;
    const height = isStudio ? 0.84 : 0.48;

    // Recessed Matte-Black Circular Thermal Intake Base
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(size * 0.43, size * 0.41, 0.09, 44),
      rubberMat,
    );
    foot.position.set(0, 0.02, 0);
    group.add(foot);

    // Machined Anodized Aluminum Unibody Enclosure with generous Apple corner radii
    const chassis = new THREE.Mesh(
      createBeveledBlock(size, height, size, isStudio ? 0.28 : 0.22, isStudio ? 0.058 : 0.042),
      bodyMat,
    );
    chassis.position.set(0, height / 2 + 0.04, 0);
    group.add(chassis);

    // Front I/O Ports (Dual USB-C/TB5 + SDXC on Mac Studio + Pinpoint Power LED)
    for (const x of isStudio ? [-0.36, -0.22] : [-0.24, -0.11]) {
      const port = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.024, 0.02), darkMat);
      port.position.set(x, 0.19, size / 2 + 0.003);
      group.add(port);
    }
    if (isStudio) {
      const sd = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.02), darkMat);
      sd.position.set(0.02, 0.19, size / 2 + 0.003);
      group.add(sd);
    }
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 12), ledMat);
    led.position.set(size * 0.31, 0.18, size / 2 + 0.006);
    group.add(led);

    // Subtle Rear Exhaust Vent Band (visible during camera orbit!)
    const rearVent = new THREE.Mesh(
      new THREE.BoxGeometry(size * 0.76, height * 0.34, 0.016),
      darkMat,
    );
    rearVent.position.set(0, height * 0.62, -size / 2 - 0.002);
    group.add(rearVent);

    core.internalGroup.position.set(0, height * 0.48, 0);
    group.add(core.internalGroup);
  } else if (isImac) {
    const standFoot = new THREE.Mesh(createBeveledBlock(0.74, 0.032, 0.6, 0.06, 0.008), bodyMat);
    standFoot.position.set(0, 0.02, 0.05);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.94, 0.035), bodyMat);
    stem.position.set(0, 0.48, -0.16);
    const panelMat = new THREE.MeshPhysicalMaterial({
      color: '#3B6FD4',
      metalness: 0.65,
      roughness: 0.22,
      clearcoat: 0.4,
    });
    shellMats.push(panelMat);
    shellBaseColors.push(new THREE.Color('#3B6FD4'));
    const panel = new THREE.Mesh(createBeveledBlock(2.24, 1.52, 0.056, 0.07, 0.012), panelMat);
    panel.position.set(0, 1.04, -0.02);
    const screenTex = createMacDisplayTexture(false);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.08, 1.14),
      new THREE.MeshStandardMaterial({
        map: screenTex,
        emissiveMap: screenTex,
        emissive: '#FFFFFF',
        emissiveIntensity: 0.65,
        roughness: 0.12,
      }),
    );
    screen.position.set(0, 1.14, 0.014);
    group.add(standFoot, stem, panel, screen);

    core.internalGroup.position.set(0, 0.45, -0.02);
    group.add(core.internalGroup);
  } else if (isMacPro) {
    const tower = new THREE.Mesh(createBeveledBlock(0.92, 1.52, 1.48, 0.12, 0.04), bodyMat);
    tower.position.set(0, 0.78, 0);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.16, 0.02), darkMat);
    grille.position.set(0, 0.78, 0.75);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), ledMat);
    led.position.set(0, 1.44, 0.755);
    group.add(tower, grille, led);

    core.internalGroup.position.set(0, 0.72, 0);
    group.add(core.internalGroup);
  }

  return {
    group,
    shellMats,
    shellBaseColors,
    ledMat,
    screenBarMesh,
    screenBarMat,
    internalGroup: core.internalGroup,
    dieMat: core.dieMat,
    dramMats: core.dramMats,
    ssdMat: core.ssdMat,
    heatpipeMat: core.heatpipeMat,
    fans: core.fans,
    airflowGroup: core.airflowGroup,
    airflowMeshes: core.airflowMeshes,
    hasFan: macFamily.hasFan,
  };
}

/**
 * Deterministic Cinema-Grade Offscreen 3D Studio Renderer for Video Studio.
 * - Baked PMREMGenerator multi-softbox studio reflections (gleaming anodized aluminum)
 * - Sculpted Apple industrial proportions + realistic dark display texture
 * - Smooth X-Ray / Thermal / Airflow internal fly-through synced to SimulationTimeline
 * - Storyboard-choreographed GSAP deterministic camera timeline (seekable to any t)
 * - Zero resource leaks via `.dispose()`
 */
export class OffscreenVideo3DStage {
  public readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rigA: BuiltMacRig;
  private rigB: BuiltMacRig | null = null;
  private camState = { x: 0, y: 1.8, z: 5.6, lookY: 0.3, rotY: -0.28, fov: 32 };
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
    storyboard?: VideoStoryboard;
  }) {
    const softWebGL = detectSoftwareWebGL();
    const renderW = softWebGL ? Math.max(320, Math.round((opts.width * 0.45) / 2) * 2) : opts.width;
    const renderH = softWebGL ? Math.max(180, Math.round((opts.height * 0.45) / 2) * 2) : opts.height;
    this.canvas = document.createElement('canvas');
    this.canvas.width = renderW;
    this.canvas.height = renderH;
    this.isVertical = opts.aspectRatio === '9:16';

    const isLight = opts.background === 'silver_gallery';
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, renderW / Math.max(1, renderH), 0.1, 45);

    // 3-Point Apple Product Studio Lighting
    const ambient = new THREE.AmbientLight(
      isLight ? 0xffffff : 0xcbd5e1,
      softWebGL ? (isLight ? 1.35 : 0.95) : (isLight ? 0.9 : 0.42),
    );
    const key = new THREE.DirectionalLight(0xffffff, 2.35);
    key.position.set(4.5, 7.5, 5.2);
    const fill = new THREE.DirectionalLight(0xbfdbfe, 1.15);
    fill.position.set(-5.8, 3.4, 2.2);
    const rim = new THREE.DirectionalLight(0x93c5fd, 1.6);
    rim.position.set(0.5, 3.2, -6.2);
    this.scene.add(ambient, key, fill, rim);

    // Dark matte obsidian turntable floor (low envMapIntensity keeps bright reflections strictly on the aluminum Macs!)
    const floorMat = new THREE.MeshStandardMaterial({
      color: isLight ? '#E6EBF2' : opts.background === 'graphite_lab' ? '#0B0F18' : '#060911',
      roughness: isLight ? 0.65 : 0.86,
      metalness: isLight ? 0.1 : 0.08,
      envMapIntensity: isLight ? 0.45 : 0.18,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(9.5, 64), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.05;
    this.scene.add(floor);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.75, 2.78, 72),
      new THREE.MeshBasicMaterial({
        color: isLight ? '#94A3B8' : '#1E3A5F',
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.045;
    this.scene.add(ring);

    this.rigA = buildMacHardwareRig(opts.macFamilyA, opts.socA);
    this.scene.add(this.rigA.group);

    if (opts.macFamilyB && opts.socB) {
      this.rigB = buildMacHardwareRig(opts.macFamilyB, opts.socB);
      this.scene.add(this.rigB.group);
      if (this.isVertical) {
        // Comfortably framed side-by-side inside 9:16 vertical margins without edge clipping
        this.rigA.group.position.set(-0.86, 0.08, 0);
        this.rigB.group.position.set(0.86, 0.08, 0);
        this.rigA.group.scale.setScalar(0.52);
        this.rigB.group.scale.setScalar(0.52);
      } else {
        this.rigA.group.position.set(-1.72, 0.06, 0);
        this.rigB.group.position.set(1.72, 0.06, 0);
        this.rigA.group.scale.setScalar(0.95);
        this.rigB.group.scale.setScalar(0.95);
      }
    } else {
      this.rigA.group.position.set(0, 0.06, 0);
      this.rigA.group.scale.setScalar(1.12);
    }

    // Build deterministic storyboard-choreographed GSAP camera timeline!
    const baseZ = opts.macFamilyB ? (this.isVertical ? 9.8 : 6.1) : 4.5;
    const baseY = this.isVertical ? 1.55 : 2.05;
    const upperLookY = this.isVertical ? -1.48 : -0.78;

    this.camState = {
      x: opts.cameraMotion === 'static' ? 0 : -1.1,
      y: baseY - 0.35,
      z: baseZ + 0.9,
      lookY: 0.35,
      rotY: -0.42,
      fov: 32,
    };

    const tl = gsap.timeline({ paused: true });
    if (opts.cameraMotion === 'static') {
      tl.to(this.camState, {
        x: 0,
        y: baseY,
        z: baseZ,
        lookY: 0.25,
        rotY: 0.15,
        duration: opts.durationSec,
        ease: 'none',
      });
    } else {
      const amp = opts.cameraMotion === 'dynamic' ? 1 : 0.45;
      const segs = opts.storyboard?.segments;
      if (segs && segs.length > 0) {
        for (const seg of segs) {
          const d = Math.max(0.1, seg.endSec - seg.startSec);
          switch (seg.cameraPreset) {
            case 'product_reveal':
              tl.to(this.camState, {
                x: 0.25 * amp,
                y: baseY - 0.15,
                z: baseZ - 0.45 * amp,
                lookY: 0.32,
                rotY: 0.22 * amp,
                fov: 31,
                duration: d,
                ease: 'power2.out',
              });
              break;
            case 'contenders_orbit':
              tl.to(this.camState, {
                x: -0.45 * amp,
                y: baseY + 0.28 * amp,
                z: baseZ + 0.1,
                lookY: upperLookY,
                rotY: -0.18 * amp,
                fov: 32,
                duration: d,
                ease: 'power2.inOut',
              });
              break;
            case 'workload_dolly':
              tl.to(this.camState, {
                x: 0.2 * amp,
                y: baseY + 0.15,
                z: baseZ - 0.55 * amp,
                lookY: this.isVertical ? -0.55 : -0.35,
                rotY: 0.16 * amp,
                fov: 30,
                duration: d,
                ease: 'sine.inOut',
              });
              break;
            case 'start_lock':
              tl.to(this.camState, {
                x: 0,
                y: baseY - 0.1,
                z: baseZ - 0.85 * amp,
                lookY: 0.34,
                rotY: 0.04,
                fov: 29,
                duration: d,
                ease: 'power3.out',
              });
              break;
            case 'race_side_by_side':
              tl.to(this.camState, {
                x: 0.32 * amp,
                y: baseY + 0.18,
                z: baseZ + 0.25,
                lookY: upperLookY,
                rotY: -0.16 * amp,
                fov: 32,
                duration: d,
                ease: 'sine.inOut',
              });
              break;
            case 'xray_flythrough':
            case 'thermal_closeup':
              // Dramatic push-in + higher angle to peer straight into translucent X-Ray SoC & spinning fans!
              tl.to(this.camState, {
                x: -0.28 * amp,
                y: baseY + 0.72 * amp,
                z: baseZ - 0.95 * amp,
                lookY: upperLookY * 0.82,
                rotY: 0.26 * amp,
                fov: 30,
                duration: d,
                ease: 'power2.inOut',
              });
              break;
            case 'finish_punch':
              tl.to(this.camState, {
                x: 0.38 * amp,
                y: baseY + 0.1,
                z: baseZ - 0.25 * amp,
                lookY: upperLookY,
                rotY: -0.22 * amp,
                fov: 31,
                duration: d,
                ease: 'power2.out',
              });
              break;
            case 'verdict_sweep':
              tl.to(this.camState, {
                x: -0.15 * amp,
                y: baseY + 0.2,
                z: baseZ + 0.3,
                lookY: upperLookY,
                rotY: 0.18 * amp,
                fov: 32,
                duration: d,
                ease: 'power1.inOut',
              });
              break;
            case 'outro_pull':
            default:
              tl.to(this.camState, {
                x: 0,
                y: baseY + 0.15,
                z: baseZ + 0.95 * amp,
                lookY: 0.28,
                rotY: 0.12 * amp,
                fov: 33,
                duration: d,
                ease: 'power2.out',
              });
              break;
          }
        }
      } else {
        const d = opts.durationSec;
        tl.to(this.camState, {
          x: -0.5 * amp,
          y: baseY + 0.25 * amp,
          z: baseZ - 0.45 * amp,
          lookY: upperLookY,
          rotY: 0.28 * amp,
          duration: d * 0.5,
          ease: 'sine.inOut',
        }).to(this.camState, {
          x: 0.35 * amp,
          y: baseY + 0.1,
          z: baseZ + 0.3 * amp,
          lookY: 0.28,
          rotY: -0.18 * amp,
          duration: d * 0.5,
          ease: 'sine.inOut',
        });
      }
    }
    this.gsapTimeline = tl;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: !softWebGL,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setSize(renderW, renderH, false);
      this.renderer.setPixelRatio(1);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = isLight ? 1.08 : 1.18;

      // Bake multi-softbox studio reflections offline on hardware GPUs (skip heavy PMREM convolution on CPU SwiftShader)
      if (!softWebGL) {
        this.envRT = createStudioEnvironmentMap(this.renderer, isLight);
        this.scene.environment = this.envRT.texture;
      }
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
    sceneKind: VideoSceneKind | boolean = 'live_exec',
    insideFocus: InsideMachineFocus | boolean = 'bandwidth',
  ): void {
    if (this.disposed || !this.renderer) return;

    // Support both new rich signature and legacy boolean calls gracefully
    const kind: VideoSceneKind =
      typeof sceneKind === 'boolean' ? (sceneKind ? 'inside' : 'live_exec') : sceneKind;
    const focus: InsideMachineFocus =
      typeof insideFocus === 'boolean' ? 'bandwidth' : insideFocus;

    const isInsideView = kind === 'inside' || kind === 'telemetry';
    const showThermalTint = isInsideView && (focus === 'thermal' || focus === 'airflow');

    this.gsapTimeline.time(videoSec);
    this.camera.fov = this.camState.fov;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(this.camState.x, this.camState.y, this.camState.z);
    this.camera.lookAt(0, this.camState.lookY, 0);

    this.rigA.group.rotation.y = this.camState.rotY + 0.24;
    this.updateRigTelemetry(this.rigA, snapA, videoSec, isInsideView, showThermalTint, focus);

    if (this.rigB && snapB) {
      this.rigB.group.rotation.y = this.camState.rotY - 0.24;
      this.updateRigTelemetry(this.rigB, snapB, videoSec, isInsideView, showThermalTint, focus);
    }

    this.renderer.render(this.scene, this.camera);
  }

  private updateRigTelemetry(
    rig: BuiltMacRig,
    snap: TelemetrySnapshot,
    videoSec: number,
    isInsideView: boolean,
    showThermalTint: boolean,
    focus: InsideMachineFocus,
  ): void {
    const tempC = snap.temperatureC ?? 42;
    const tempColor = tempToThermalColor(tempC);
    const statusColor =
      snap.phase === 'oom_failed' || snap.status === 'insufficient_memory'
        ? '#EF4444'
        : snap.phase === 'completed'
          ? '#10B981'
          : '#38BDF8';

    rig.ledMat.color.set(statusColor);
    rig.ledMat.emissive.set(statusColor);

    // Smooth translucent smoked-glass X-Ray shell in Inside-the-Machine view (reveals SoC die, heatpipes & spinning fans!)
    rig.shellMats.forEach((mat, i) => {
      const baseCol = rig.shellBaseColors[i]!;
      if (isInsideView) {
        mat.transparent = true;
        mat.opacity = 0.15;
        mat.depthWrite = false;
        mat.color.set('#0F172A');
        mat.emissive.set(showThermalTint ? tempColor : '#1E293B');
        mat.emissiveIntensity = showThermalTint ? 0.12 : 0.08;
      } else {
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = true;
        mat.color.copy(baseCol);
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      }
    });

    // Reveal & animate internal Apple Silicon SoC, LPDDR5X memory, SSD, heatpipes & fans!
    rig.internalGroup.visible = isInsideView;
    if (isInsideView) {
      const gpuFrac = Math.min(1, Math.max(0, snap.gpuUtilization / 100));
      rig.dieMat.emissive.set(showThermalTint ? tempColor : statusColor);
      rig.dieMat.emissiveIntensity = 1.15 + gpuFrac * 1.65;

      const memFrac = Math.min(1, snap.memoryUsageGiB / Math.max(1, snap.physicalMemoryGiB));
      const dramColor =
        snap.memoryPressure === 'oom'
          ? '#EF4444'
          : snap.memoryPressure === 'critical' || snap.swapUsageGiB > 0.2
            ? '#F59E0B'
            : '#38BDF8';
      rig.dramMats.forEach((dMat) => {
        dMat.emissive.set(dramColor);
        dMat.emissiveIntensity = 0.35 + memFrac * 1.1;
      });

      const ssdActive = snap.swapUsageGiB > 0.15 || snap.ssdReadMBs > 80;
      rig.ssdMat.emissive.set(snap.swapUsageGiB > 0.15 ? '#F59E0B' : '#38BDF8');
      rig.ssdMat.emissiveIntensity = ssdActive ? 1.15 : 0.08;

      rig.heatpipeMat.emissive.set(showThermalTint ? tempColor : '#000000');
      rig.heatpipeMat.emissiveIntensity = showThermalTint ? Math.max(0.1, (tempC - 35) / 85) : 0;

      // Deterministic fan rotor angle driven strictly by real RPM (0 on fanless Macs!)
      const rpm = rig.hasFan ? (snap.fanRpm ?? 0) : 0;
      rig.fans.forEach((rotor, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        rotor.rotation.y = dir * videoSec * (rpm / 1000) * 6.5;
      });

      // Airflow ribbons visible for airflow/thermal focus
      rig.airflowGroup.visible = focus === 'airflow' || focus === 'thermal';
      if (rig.airflowGroup.visible) {
        const speed = rig.hasFan ? 0.5 + (snap.fanDutyPct / 100) * 2.1 : 0.24;
        for (const item of rig.airflowMeshes) {
          const p = (videoSec * speed + item.phase) % 1;
          if (!rig.hasFan) {
            item.mesh.position.set(item.x, 0.12 + p * 0.65, 0);
            item.mesh.rotation.x = 0;
            item.mat.color.set(tempColor);
            item.mat.emissive.set(tempColor);
          } else if (item.isIntake) {
            item.mesh.position.set(item.x * (1.2 - p * 0.5), 0.12, 0.72 - p * 0.75);
            item.mesh.rotation.x = Math.PI / 2;
            item.mat.color.set('#38BDF8');
            item.mat.emissive.set('#0EA5E9');
          } else {
            item.mesh.position.set(item.x * 0.7, 0.22 + p * 0.18, -0.1 - p * 0.85);
            item.mesh.rotation.x = Math.PI / 2;
            item.mat.color.set(tempColor);
            item.mat.emissive.set(tempColor);
          }
        }
      }
    }

    if (rig.screenBarMesh && rig.screenBarMat) {
      rig.screenBarMesh.scale.x = Math.max(0.03, snap.taskProgress);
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
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.emissiveMap?.dispose();
          m.dispose();
        });
      }
    });
    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer = null;
    }
  }
}
