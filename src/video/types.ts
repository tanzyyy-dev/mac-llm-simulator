import type { Currency, Locale } from '@/types';
import type { SimulationEvent, SimulationTimeline } from '@/sim';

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
  | 'live_exec'
  | 'telemetry'
  | 'verdict'
  | 'outro';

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
  cameraPreset: 'hero_orbit' | 'specs_side' | 'work_push' | 'race_wide' | 'thermal_close' | 'verdict_sweep' | 'outro_pull';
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
  /** Uniform time-scale applied equally to ALL machines during live_exec */
  timeScaleFactor: number;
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

export const DEFAULT_VIDEO_SETTINGS: VideoExportSettings = {
  templateId: 'hardware_race',
  aspectRatio: '16:9',
  resolution: '1080p',
  fps: 30,
  durationSec: 30,
  format: 'mp4',
  quality: 'high',
  bitrateMbps: 8,
  locale: 'ja',
  currency: 'JPY',
  showCaptions: true,
  enableFanAudio: true,
  enableSfx: true,
  enableBgm: false,
  showWatermark: true,
  background: 'obsidian_studio',
  cameraMotion: 'dynamic',
  showThermalMetrics: true,
  showPowerMetrics: true,
  showMemoryBreakdown: true,
};
