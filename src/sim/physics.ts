import type { MacFamily, SocSpec } from '@/schemas';
import type { MemoryPressureLevel } from './types';

export interface ThermalEnvelope {
  /** Die thermal capacitance (J/°C) */
  dieCapacitance: number;
  /** Chassis thermal capacitance (J/°C) */
  chassisCapacitance: number;
  /** Thermal resistance from die to chassis/heatsink (°C/W) */
  rDieToChassis: number;
  /** Passive thermal resistance from chassis to ambient air (°C/W) */
  rPassiveToAmbient: number;
  /** Active cooling thermal resistance at 100% fan duty (°C/W) */
  rActiveMaxToAmbient: number;
  /** Maximum fan RPM (0 for fanless Macs) */
  maxFanRpm: number;
  /** Idle fan RPM when active (0 for fanless Macs or zero-RPM idle MBP) */
  minFanRpm: number;
  /** Die temperature where fan starts ramping (°C) */
  fanRampStartC: number;
  /** Die temperature where conceptual thermal throttling starts (°C) */
  throttleStartC: number;
  /** Max conceptual package power (W) */
  maxSocWatts: number;
  /** Idle package power (W) */
  idleWatts: number;
  /** Notebook battery capacity in Wh (null for desktop Macs) */
  batteryCapacityWh: number | null;
}

/**
 * Conceptual hardware thermal & power envelopes derived from chassis class & SoC tier.
 * IMPORTANT: Explicitly tagged "conceptual" in telemetry and video outputs — not claimed
 * as per-unit lab instrumentation. Designed to be calibrated when measured data is added.
 */
export function getHardwareThermalEnvelope(macFamily: MacFamily, soc: SocSpec): ThermalEnvelope {
  const tierWatts =
    soc.tier === 'ultra'
      ? { idle: 26, max: 185 }
      : soc.tier === 'max'
        ? { idle: 14, max: 86 }
        : soc.tier === 'pro'
          ? { idle: 10, max: 52 }
          : { idle: 6, max: 26 };

  const batteryCapacityWh =
    macFamily.formFactor === 'macbook-air'
      ? (macFamily.displaySizeInches ?? 13) >= 15
        ? 66.5
        : 53.8
      : macFamily.formFactor === 'macbook-pro'
        ? (macFamily.displaySizeInches ?? 14) >= 16
          ? 99.6
          : 72.4
        : null;

  if (!macFamily.hasFan || macFamily.cooling === 'fanless') {
    return {
      dieCapacitance: 24,
      chassisCapacitance: 360,
      rDieToChassis: 1.55,
      rPassiveToAmbient: 3.15,
      rActiveMaxToAmbient: 3.15,
      maxFanRpm: 0,
      minFanRpm: 0,
      fanRampStartC: 999,
      throttleStartC: 94,
      maxSocWatts: tierWatts.max,
      idleWatts: tierWatts.idle,
      batteryCapacityWh,
    };
  }

  if (macFamily.cooling === 'workstation-active') {
    return {
      dieCapacitance: 52,
      chassisCapacitance: 1250,
      rDieToChassis: 0.36,
      rPassiveToAmbient: 1.1,
      rActiveMaxToAmbient: 0.24,
      maxFanRpm: 3100,
      minFanRpm: 1300,
      fanRampStartC: 62,
      throttleStartC: 100,
      maxSocWatts: tierWatts.max,
      idleWatts: tierWatts.idle,
      batteryCapacityWh: null,
    };
  }

  if (macFamily.cooling === 'desktop-active') {
    return {
      dieCapacitance: 34,
      chassisCapacitance: 680,
      rDieToChassis: 0.62,
      rPassiveToAmbient: 1.8,
      rActiveMaxToAmbient: 0.52,
      maxFanRpm: 4200,
      minFanRpm: 1200,
      fanRampStartC: 64,
      throttleStartC: 98,
      maxSocWatts: tierWatts.max,
      idleWatts: tierWatts.idle,
      batteryCapacityWh: null,
    };
  }

  // MacBook Pro (single-fan or dual-fan)
  const isDual = macFamily.cooling === 'dual-fan';
  return {
    dieCapacitance: isDual ? 34 : 28,
    chassisCapacitance: isDual ? 540 : 450,
    rDieToChassis: isDual ? 0.68 : 0.92,
    rPassiveToAmbient: 2.1,
    rActiveMaxToAmbient: isDual ? 0.56 : 0.78,
    maxFanRpm: isDual ? 5400 : 4800,
    minFanRpm: 0, // Modern MacBook Pro keeps fans silent at low thermal load
    fanRampStartC: 64,
    throttleStartC: 97,
    maxSocWatts: tierWatts.max,
    idleWatts: tierWatts.idle,
    batteryCapacityWh,
  };
}

export interface ThermalStepState {
  dieTempC: number;
  chassisTempC: number;
  fanDutyPct: number;
  fanRpm: number;
  throttleFactor: number;
}

/**
 * Advances the 2-node conceptual RC thermal model by `dtSec`.
 * Guarantees realistic thermal inertia (no instant temperature teleports) and
 * strictly 0 RPM on fanless Macs.
 */
export function stepThermalModel(
  prev: ThermalStepState,
  env: ThermalEnvelope,
  macFamily: MacFamily,
  powerWatts: number,
  ambientTempC: number,
  dtSec: number,
): ThermalStepState {
  // Target fan duty driven by current die temperature (strictly 0 on fanless Macs)
  let targetFanDuty = 0;
  if (env.maxFanRpm > 0 && macFamily.hasFan) {
    if (prev.dieTempC <= env.fanRampStartC) {
      targetFanDuty = env.minFanRpm > 0 ? (env.minFanRpm / env.maxFanRpm) * 100 : 0;
    } else {
      const span = Math.max(8, env.throttleStartC - env.fanRampStartC);
      const frac = Math.min(1, (prev.dieTempC - env.fanRampStartC) / span);
      const minPct = (env.minFanRpm / env.maxFanRpm) * 100;
      targetFanDuty = minPct + (100 - minPct) * Math.pow(frac, 1.3);
    }
  }

  // Smooth fan spin-up / spin-down inertia
  const fanAlpha = Math.min(1, dtSec * 0.45);
  const fanDutyPct = macFamily.hasFan
    ? prev.fanDutyPct + (targetFanDuty - prev.fanDutyPct) * fanAlpha
    : 0;
  const fanRpm =
    macFamily.hasFan && env.maxFanRpm > 0
      ? Math.round((fanDutyPct / 100) * env.maxFanRpm)
      : 0;

  // Effective thermal resistance from chassis to ambient decreases with active airflow
  const coolingBlend = Math.min(1, Math.max(0, fanDutyPct / 100));
  const rChassisAmbient =
    env.rPassiveToAmbient - (env.rPassiveToAmbient - env.rActiveMaxToAmbient) * coolingBlend;

  // 2-node RC integration (sub-stepped for numerical stability)
  const subSteps = 4;
  const h = dtSec / subSteps;
  let tDie = prev.dieTempC;
  let tChassis = prev.chassisTempC;
  for (let i = 0; i < subSteps; i++) {
    const qDieToChassis = (tDie - tChassis) / env.rDieToChassis;
    const qChassisToAmbient = (tChassis - ambientTempC) / rChassisAmbient;
    tDie += ((powerWatts - qDieToChassis) / env.dieCapacitance) * h;
    tChassis += ((qDieToChassis - qChassisToAmbient) / env.chassisCapacitance) * h;
  }

  // Clamp within sane physical bounds
  tDie = Math.max(ambientTempC + 2, Math.min(106, tDie));
  tChassis = Math.max(ambientTempC + 1, Math.min(62, tChassis));

  // Conceptual thermal throttling only above throttleStartC, bounded by macFamily.sustainedThermalFactor
  let throttleFactor = 1.0;
  if (tDie > env.throttleStartC) {
    const excess = Math.min(1, (tDie - env.throttleStartC) / 10);
    const maxDrop = 1 - macFamily.sustainedThermalFactor;
    throttleFactor = 1 - excess * maxDrop;
  }

  return {
    dieTempC: Number(tDie.toFixed(1)),
    chassisTempC: Number(tChassis.toFixed(1)),
    fanDutyPct: Number(fanDutyPct.toFixed(1)),
    fanRpm,
    throttleFactor: Number(throttleFactor.toFixed(3)),
  };
}

export interface MemoryPressureResult {
  pressure: MemoryPressureLevel;
  compressedGiB: number;
  swapUsageGiB: number;
  swapSpeedPenalty: number; // 1.0 = no penalty, <1.0 = swap slowdown
  metalOom: boolean;
}

/**
 * Evaluates live unified memory pressure, macOS compression, CPU swap spill, and
 * honest Metal GPU OOM failure (never assuming swap infinitely extends GPU memory).
 */
export function evaluateMemoryPressure(params: {
  physicalMemoryGiB: number;
  gpuWorkingSetLimitGiB: number;
  totalAiGpuGiB: number;
  osAndAppsGiB: number;
  safetyMarginGiB: number;
}): MemoryPressureResult {
  const { physicalMemoryGiB, gpuWorkingSetLimitGiB, totalAiGpuGiB, osAndAppsGiB, safetyMarginGiB } =
    params;

  const totalRaw = totalAiGpuGiB + osAndAppsGiB + safetyMarginGiB;
  const utilRatio = totalRaw / Math.max(1, physicalMemoryGiB);

  // Metal GPU buffers CANNOT reliably run via SSD swap once significantly above GPU wired working set
  const gpuOverageGiB = totalAiGpuGiB - gpuWorkingSetLimitGiB;
  const hardPhysicalOverageGiB = totalAiGpuGiB + Math.min(2.5, osAndAppsGiB * 0.45) - physicalMemoryGiB;

  if (gpuOverageGiB > 0.75 || hardPhysicalOverageGiB > 0.25) {
    return {
      pressure: 'oom',
      compressedGiB: Number(Math.min(osAndAppsGiB * 0.4, 3.2).toFixed(2)),
      swapUsageGiB: Number(Math.max(0, totalRaw - physicalMemoryGiB).toFixed(2)),
      swapSpeedPenalty: 0,
      metalOom: true,
    };
  }

  if (utilRatio < 0.7) {
    return {
      pressure: 'nominal',
      compressedGiB: 0,
      swapUsageGiB: 0,
      swapSpeedPenalty: 1.0,
      metalOom: false,
    };
  }

  if (utilRatio < 0.85) {
    const compressedGiB = Number(((utilRatio - 0.7) * osAndAppsGiB * 0.6).toFixed(2));
    return {
      pressure: 'elevated',
      compressedGiB,
      swapUsageGiB: 0,
      swapSpeedPenalty: 0.97,
      metalOom: false,
    };
  }

  // High or Critical: macOS compresses inactive CPU pages and pages out non-GPU resident app pages to SSD swap
  const compressedGiB = Number(Math.min(osAndAppsGiB * 0.35, 3.0).toFixed(2));
  const excessOverPhys = Math.max(0, totalRaw - compressedGiB - physicalMemoryGiB * 0.93);
  const swapUsageGiB = Number(Math.min(osAndAppsGiB * 0.85, excessOverPhys).toFixed(2));
  const pressure: MemoryPressureLevel = utilRatio >= 0.95 || swapUsageGiB > 1.2 ? 'critical' : 'high';
  // Conceptual swap + memory-pressure bandwidth degradation (0.62–0.90)
  const swapSpeedPenalty = Number(
    Math.max(0.55, 0.92 - swapUsageGiB * 0.075 - Math.max(0, gpuOverageGiB) * 0.18).toFixed(3),
  );

  return {
    pressure,
    compressedGiB,
    swapUsageGiB,
    swapSpeedPenalty,
    metalOom: false,
  };
}
