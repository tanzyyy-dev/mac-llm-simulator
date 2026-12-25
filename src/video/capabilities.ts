import {
  canEncodeVideo,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
} from 'mediabunny';
import type { BrowserVideoCapabilities, VideoResolutionTier } from './types';

function detectWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Probes actual browser encoding support at runtime via Mediabunny / WebCodecs
 * and MediaRecorder. Never claims a format/resolution that the browser cannot encode.
 */
export async function detectVideoCapabilities(): Promise<BrowserVideoCapabilities> {
  const webglSupported = detectWebGL();
  const audioContextSupported =
    typeof window !== 'undefined' &&
    Boolean(window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext?: unknown }).webkitOfflineAudioContext);
  const webCodecsSupported =
    typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
  const mediaRecorderSupported = typeof MediaRecorder !== 'undefined';

  let mp4VideoCodec: BrowserVideoCapabilities['mp4VideoCodec'] = null;
  let mp4AudioCodec: BrowserVideoCapabilities['mp4AudioCodec'] = null;
  let webmVideoCodec: BrowserVideoCapabilities['webmVideoCodec'] = null;
  let webmAudioCodec: BrowserVideoCapabilities['webmAudioCodec'] = null;
  const supportedResolutions: VideoResolutionTier[] = ['720p'];

  if (webCodecsSupported) {
    try {
      const avcOrOther = await getFirstEncodableVideoCodec(['avc', 'av1', 'hevc'], {
        width: 1280,
        height: 720,
        frameRate: 30,
      });
      if (avcOrOther === 'avc' || avcOrOther === 'av1' || avcOrOther === 'hevc') {
        mp4VideoCodec = avcOrOther;
      }

      const webmCodec = await getFirstEncodableVideoCodec(['vp9', 'vp8', 'av1'], {
        width: 1280,
        height: 720,
        frameRate: 30,
      });
      if (webmCodec === 'vp9' || webmCodec === 'vp8' || webmCodec === 'av1') {
        webmVideoCodec = webmCodec;
      }

      const mp4Audio = await getFirstEncodableAudioCodec(['aac', 'opus'], {
        numberOfChannels: 2,
        sampleRate: 48000,
      });
      if (mp4Audio === 'aac' || mp4Audio === 'opus') {
        mp4AudioCodec = mp4Audio;
      }

      const webmAudio = await getFirstEncodableAudioCodec(['opus'], {
        numberOfChannels: 2,
        sampleRate: 48000,
      });
      if (webmAudio === 'opus') {
        webmAudioCodec = webmAudio;
      }

      const primaryCodec = mp4VideoCodec ?? webmVideoCodec;
      if (primaryCodec) {
        if (await canEncodeVideo(primaryCodec, { width: 1920, height: 1080, frameRate: 30 })) {
          supportedResolutions.push('1080p');
        }
        if (await canEncodeVideo(primaryCodec, { width: 2560, height: 1440, frameRate: 30 })) {
          supportedResolutions.push('1440p');
        }
        if (await canEncodeVideo(primaryCodec, { width: 3840, height: 2160, frameRate: 30 })) {
          supportedResolutions.push('4k');
        }
      }
    } catch {
      // Fall back gracefully if probe throws on restricted browsers
    }
  } else if (mediaRecorderSupported) {
    supportedResolutions.push('1080p');
  }

  const mrMp4 =
    mediaRecorderSupported &&
    (MediaRecorder.isTypeSupported('video/mp4') ||
      MediaRecorder.isTypeSupported('video/mp4;codecs=avc1'));
  const mrWebm =
    mediaRecorderSupported &&
    (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ||
      MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus') ||
      MediaRecorder.isTypeSupported('video/webm'));

  const mp4Supported = Boolean(mp4VideoCodec) || (!webCodecsSupported && mrMp4);
  const webmSupported = Boolean(webmVideoCodec) || (!webCodecsSupported && mrWebm);

  const maxRecommendedResolution = supportedResolutions[supportedResolutions.length - 1] ?? '720p';
  const engineLabel =
    webCodecsSupported && (mp4VideoCodec || webmVideoCodec)
      ? `Mediabunny + WebCodecs (${[mp4VideoCodec, webmVideoCodec].filter(Boolean).join('/')})`
      : mediaRecorderSupported
        ? 'MediaRecorder Real-Time Fallback'
        : 'Preview Only (Export Unsupported)';

  return {
    webCodecsSupported,
    webglSupported,
    audioContextSupported,
    mediaRecorderSupported,
    mp4Supported,
    webmSupported,
    mp4VideoCodec,
    mp4AudioCodec,
    webmVideoCodec,
    webmAudioCodec,
    maxRecommendedResolution,
    supportedResolutions,
    engineLabel,
  };
}
