import type { Currency, Locale } from '@/types';
import type { SimulationEvent, SimulationTimeline } from '@/sim';
import type { BgmTrackId } from '@/audio/assetLoader';

export type VideoTemplateId =
  | 'hardware_race'
  | 'memory_stress'
  | 'thermal_endurance'
  | 'local_ai_agent'
  | 'cinematic_comparison';

export type VideoAspectRatio = '16:9' | '9:16' | '1:1';
export type VideoResolutionTier = '720p' | '1080p' | '1440p' | '4k';
export type VideoFormat = 'mp4' | 'webm';
export type VideoQualityPreset = 'medium' | 'high' | 'very-high';
export type VideoCameraMotion = 'dynamic' | 'subtle' | 'static';
export type VideoBackgroundStyle = 'obsidian_studio' | 'graphite_lab' | 'silver_gallery';

export interface VideoExportSettings {
  templateId: VideoTemplateId;
  aspectRatio: VideoAspectRatio;
  resolution: VideoResolutionTier;
  fps: 30 | 60;
  durationSec: number;
  format: VideoFormat;
  quality: VideoQualityPreset;
  bitrateMbps: number;
  locale: Locale;
  currency: Currency;
  showCaptions: boolean;
  enableFanAudio: boolean;
  enableSfx: boolean;
  enableBgm: boolean;
  bgmTrack: BgmTrackId;
  enableNarration: boolean;
  bgmVolume: number;
  sfxVolume: number;
  fanVolume: number;
  narrationVolume: number;
  showWatermark: boolean;
  background: VideoBackgroundStyle;
  cameraMotion: VideoCameraMotion;
  showThermalMetrics: boolean;
  showPowerMetrics: boolean;
  showMemoryBreakdown: boolean;
  customTitle?: string;
}

export type VideoSceneKind =
  | 'intro'
  | 'specs'
  | 'workload'
  | 'start'
  | 'live_exec'
  | 'inside'
  | 'telemetry'
  | 'finish'
  | 'verdict'
  | 'outro';

export type InsideMachineFocus = 'memory' | 'thermal' | 'airflow' | 'bandwidth';

export type VideoCameraPreset =
  | 'product_reveal'
  | 'contenders_orbit'
  | 'workload_dolly'
  | 'start_lock'
  | 'race_side_by_side'
  | 'xray_flythrough'
  | 'thermal_closeup'
  | 'finish_punch'
  | 'verdict_sweep'
  | 'outro_pull';

export interface VideoSceneSegment {
  id: string;
  index: number;
  kind: VideoSceneKind;
  startSec: number;
  endSec: number;
  simStartSec: number;
  simEndSec: number;
  title: string;
  titleJa: string;
  caption: string;
  captionJa: string;
  cameraPreset: VideoCameraPreset;
  insideFocus?: InsideMachineFocus;
}

export interface VideoExtractedEvent {
  event: SimulationEvent;
  machineLabel: string;
  videoTimestampSec: number;
}

export interface VideoStoryboard {
  templateId: VideoTemplateId;
  durationSec: number;
  simDurationSec: number;
  /** Uniform time-scale applied equally to ALL machines during live execution (never distorted!) */
  timeScaleFactor: number;
  /** Dominant physical phenomenon selected automatically from real simulation events */
  dominantFocus: InsideMachineFocus;
  segments: VideoSceneSegment[];
  extractedEvents: VideoExtractedEvent[];
}

export interface BrowserVideoCapabilities {
  webCodecsSupported: boolean;
  webglSupported: boolean;
  audioContextSupported: boolean;
  mediaRecorderSupported: boolean;
  mp4Supported: boolean;
  webmSupported: boolean;
  mp4VideoCodec: 'avc' | 'av1' | 'hevc' | null;
  mp4AudioCodec: 'aac' | 'opus' | null;
  webmVideoCodec: 'vp9' | 'vp8' | 'av1' | null;
  webmAudioCodec: 'opus' | null;
  maxRecommendedResolution: VideoResolutionTier;
  supportedResolutions: VideoResolutionTier[];
  engineLabel: string;
}

export interface VideoRenderProgress {
  phase: 'preparing' | 'rendering_audio' | 'encoding_frames' | 'finalizing' | 'completed' | 'canceled' | 'error';
  currentFrame: number;
  totalFrames: number;
  progressPct: number;
  elapsedSec: number;
  etaSec: number | null;
  message: string;
}

export interface VideoExportResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
  format: VideoFormat;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  totalFrames: number;
  hasAudio: boolean;
  byteSize: number;
  engine: 'mediabunny-webcodecs' | 'mediarecorder-fallback';
  renderElapsedSec: number;
}

export interface VideoRenderInput {
  settings: VideoExportSettings;
  storyboard: VideoStoryboard;
  timelineA: SimulationTimeline;
  timelineB?: SimulationTimeline | null;
  siteUrl: string;
}

/**
 * Computes exact even pixel dimensions (required by H.264/AVC and VP9 encoders)
 * for any (aspectRatio, resolutionTier) pair.
 */
export function resolveVideoDimensions(
  aspectRatio: VideoAspectRatio,
  resolution: VideoResolutionTier,
): { width: number; height: number } {
  const shortSide =
    resolution === '720p'
      ? 720
      : resolution === '1080p'
        ? 1080
        : resolution === '1440p'
          ? 1440
          : 2160;

  if (aspectRatio === '1:1') {
    return { width: shortSide, height: shortSide };
  }
  const longSide = Math.round((shortSide * 16) / 9 / 2) * 2;
  if (aspectRatio === '9:16') {
    return { width: shortSide, height: longSide };
  }
  return { width: longSide, height: shortSide };
}

export function getRecommendedBgmForTemplate(templateId: VideoTemplateId): BgmTrackId {
  switch (templateId) {
    case 'hardware_race':
      return 'hardware_race';
    case 'cinematic_comparison':
      return 'cinematic_technology';
    case 'memory_stress':
    case 'thermal_endurance':
      return 'scientific_ambient';
    case 'local_ai_agent':
      return 'minimal_electronic';
  }
}

export const DEFAULT_VIDEO_SETTINGS: VideoExportSettings = {
  templateId: 'hardware_race',
  aspectRatio: '16:9',
  resolution: '1080p',
  fps: 30,
  durationSec: 30,
  format: 'mp4',
  quality: 'high',
  bitrateMbps: 10,
  locale: 'ja',
  currency: 'JPY',
  showCaptions: true,
  enableFanAudio: true,
  enableSfx: true,
  enableBgm: true,
  bgmTrack: 'hardware_race',
  enableNarration: false,
  bgmVolume: 0.42,
  sfxVolume: 0.7,
  fanVolume: 0.72,
  narrationVolume: 0.96,
  showWatermark: true,
  background: 'obsidian_studio',
  cameraMotion: 'dynamic',
  showThermalMetrics: true,
  showPowerMetrics: true,
  showMemoryBreakdown: true,
};
