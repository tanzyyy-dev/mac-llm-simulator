import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
  WebMOutputFormat,
} from 'mediabunny';
import { renderOfflineSoundtrack } from '@/audio/acousticEngine';
import { detectSoftwareWebGL } from '@/hooks/useEnvironment';
import { getStateAtTime } from '@/sim';
import { detectVideoCapabilities } from './capabilities';
import { evaluateStoryboardAtTime } from './director';
import { renderCompositeVideoFrame } from './frameCompositor';
import { OffscreenVideo3DStage } from './scene3dOffscreen';
import {
  resolveVideoDimensions,
  type VideoExportResult,
  type VideoRenderInput,
  type VideoRenderProgress,
} from './types';

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Deterministic serverless video exporter.
 * - Primary engine: Mediabunny + WebCodecs frame-by-frame sequential encoding with
 *   backpressure and synchronized OfflineAudioContext stereo soundtrack.
 * - Automatic fallback: Canvas.captureStream + MediaRecorder when WebCodecs is unavailable.
 * - Strictly releases WebGL renderer, canvases, and encoder handles on completion or cancel.
 */
export async function exportSimulationVideo(
  input: VideoRenderInput,
  onProgress: (p: VideoRenderProgress) => void,
  signal?: AbortSignal,
): Promise<VideoExportResult> {
  const startedAt = performance.now();
  const { settings, storyboard, timelineA, timelineB, siteUrl } = input;
  const { width, height } = resolveVideoDimensions(settings.aspectRatio, settings.resolution);
  const fps = settings.fps;
  const durationSec = storyboard.durationSec;
  const totalFrames = Math.max(1, Math.round(durationSec * fps));
  const frameDurationSec = 1 / fps;

  onProgress({
    phase: 'preparing',
    currentFrame: 0,
    totalFrames,
    progressPct: 1,
    elapsedSec: 0,
    etaSec: null,
    message: 'Probing browser WebCodecs & initializing 3D studio…',
  });

  const caps = await detectVideoCapabilities();
  if (signal?.aborted) throw new DOMException('Video export canceled', 'AbortError');

  // Create composite output canvas & dedicated offscreen Three.js stage
  const compositeCanvas = document.createElement('canvas');
  compositeCanvas.width = width;
  compositeCanvas.height = height;
  const ctx = compositeCanvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Failed to acquire 2D canvas context for video compositing.');

  // Render 3D stage at crisp capped resolution (max 1280 long side) while compositing Canvas2D at exact native target resolution!
  const stageScale = Math.min(1, 1280 / Math.max(width, height));
  const stageW = Math.max(320, Math.round((width * stageScale) / 2) * 2);
  const stageH = Math.max(320, Math.round((height * stageScale) / 2) * 2);

  const stage3D = new OffscreenVideo3DStage({
    width: stageW,
    height: stageH,
    aspectRatio: settings.aspectRatio,
    durationSec,
    cameraMotion: settings.cameraMotion,
    background: settings.background,
    macFamilyA: timelineA.macFamily,
    socA: timelineA.soc,
    macFamilyB: timelineB?.macFamily ?? null,
    socB: timelineB?.soc ?? null,
    storyboard,
  });

  const wantsAudio =
    settings.enableFanAudio ||
    settings.enableSfx ||
    (settings.enableBgm && settings.bgmTrack !== 'none') ||
    settings.enableNarration;
  const useMediabunny =
    caps.webCodecsSupported &&
    ((settings.format === 'mp4' && Boolean(caps.mp4VideoCodec)) ||
      (settings.format === 'webm' && Boolean(caps.webmVideoCodec)) ||
      Boolean(caps.mp4VideoCodec || caps.webmVideoCodec));

  try {
    if (useMediabunny) {
      // Pick best actually-supported container + codec pair
      const actualFormat =
        settings.format === 'mp4' && caps.mp4VideoCodec
          ? 'mp4'
          : settings.format === 'webm' && caps.webmVideoCodec
            ? 'webm'
            : caps.mp4VideoCodec
              ? 'mp4'
              : 'webm';
      const videoCodec = actualFormat === 'mp4' ? caps.mp4VideoCodec! : caps.webmVideoCodec!;
      const audioCodec = actualFormat === 'mp4' ? caps.mp4AudioCodec : caps.webmAudioCodec;

      // 1. Pre-render frame-accurate stereo audio track via OfflineAudioContext
      let renderedAudio: AudioBuffer | null = null;
      if (wantsAudio && audioCodec && caps.audioContextSupported) {
        onProgress({
          phase: 'rendering_audio',
          currentFrame: 0,
          totalFrames,
          progressPct: 4,
          elapsedSec: (performance.now() - startedAt) / 1000,
          etaSec: null,
          message: 'Synthesizing synchronized audio soundtrack…',
        });
        renderedAudio = await renderOfflineSoundtrack({
          durationSec,
          sampleRate: 48000,
          timelineA,
          timelineB,
          storyboard,
          mapVideoTimeToSimTime: (vt) => evaluateStoryboardAtTime(storyboard, vt).simTimeSec,
          enableFanAudio: settings.enableFanAudio,
          enableSfx: settings.enableSfx,
          enableBgm: settings.enableBgm,
          bgmTrack: settings.bgmTrack,
          enableNarration: settings.enableNarration,
          locale: settings.locale,
          levels: {
            bgm: settings.bgmVolume,
            cinematicSfx: settings.sfxVolume,
            fan: settings.fanVolume,
            narration: settings.narrationVolume,
          },
        });
        if (signal?.aborted) throw new DOMException('Video export canceled', 'AbortError');
      }

      // 2. Wire Mediabunny Output + CanvasSource + optional AudioBufferSource
      const target = new BufferTarget();
      const format =
        actualFormat === 'mp4'
          ? new Mp4OutputFormat({ fastStart: 'in-memory' })
          : new WebMOutputFormat();

      const output = new Output({ format, target });
      const bitrateBps = Math.max(1_500_000, Math.round(settings.bitrateMbps * 1_000_000));
      const useRealtimeLatency = detectSoftwareWebGL() || videoCodec === 'av1';
      const videoSource = new CanvasSource(compositeCanvas, {
        codec: videoCodec,
        quality: new Quality({ bitrate: bitrateBps, bitrateMode: 'variable' }),
        keyFrameInterval: 2,
        latencyMode: useRealtimeLatency ? 'realtime' : 'quality',
      });
      output.addVideoTrack(videoSource, { frameRate: fps });

      let audioSource: AudioBufferSource | null = null;
      if (renderedAudio && audioCodec) {
        audioSource = new AudioBufferSource({
          codec: audioCodec,
          quality: new Quality('high'),
        });
        output.addAudioTrack(audioSource);
      }

      await output.start();

      // Feed audio concurrently with the video loop so Mediabunny's interleaved muxer
      // NEVER stalls waiting for the second track's timestamps!
      let audioFeedError: unknown = null;
      const audioFeedPromise: Promise<void> =
        audioSource && renderedAudio
          ? audioSource.add(renderedAudio).catch((err) => {
              audioFeedError = err;
            })
          : Promise.resolve();

      // 3. Stream every frame deterministically into WebCodecs with backpressure!
      const encodeStart = performance.now();
      for (let i = 0; i < totalFrames; i++) {
        if (signal?.aborted) {
          await output.cancel();
          throw new DOMException('Video export canceled', 'AbortError');
        }

        const videoSec = i * frameDurationSec;
        const { segment, simTimeSec } = evaluateStoryboardAtTime(storyboard, videoSec);
        const snapA = getStateAtTime(timelineA, simTimeSec);
        const snapB = timelineB ? getStateAtTime(timelineB, simTimeSec) : null;

        if (stage3D.hasWebGL) {
          stage3D.renderAtTime(
            videoSec,
            snapA,
            snapB,
            segment.kind,
            segment.insideFocus ?? storyboard.dominantFocus,
          );
        }
        renderCompositeVideoFrame({
          ctx,
          width,
          height,
          videoSec,
          settings,
          storyboard,
          timelineA,
          timelineB,
          canvas3D: stage3D.hasWebGL ? stage3D.canvas : null,
          siteUrl,
        });

        // Awaiting .add() enforces WebCodecs encoder backpressure & closes VideoFrame internally
        await videoSource.add(videoSec, frameDurationSec, {
          keyFrame: i === 0 || i % (fps * 2) === 0,
        });

        if (i % 5 === 0 || i === totalFrames - 1) {
          const elapsed = (performance.now() - startedAt) / 1000;
          const encElapsed = (performance.now() - encodeStart) / 1000;
          const framesDone = i + 1;
          const eta = framesDone > 5 ? (encElapsed / framesDone) * (totalFrames - framesDone) : null;
          onProgress({
            phase: 'encoding_frames',
            currentFrame: framesDone,
            totalFrames,
            progressPct: Number((5 + (framesDone / totalFrames) * 88).toFixed(1)),
            elapsedSec: Number(elapsed.toFixed(1)),
            etaSec: eta !== null ? Number(eta.toFixed(1)) : null,
            message: `Encoding frame ${framesDone} / ${totalFrames}`,
          });
          await yieldToUi();
        }
      }

      await audioFeedPromise;
      if (audioFeedError) {
        throw audioFeedError;
      }

      onProgress({
        phase: 'finalizing',
        currentFrame: totalFrames,
        totalFrames,
        progressPct: 96,
        elapsedSec: Number(((performance.now() - startedAt) / 1000).toFixed(1)),
        etaSec: 0.5,
        message: `Muxing ${actualFormat.toUpperCase()} container…`,
      });

      await output.finalize();
      const buffer = target.buffer;
      if (!buffer || buffer.byteLength === 0) {
        throw new Error('Mediabunny produced an empty video buffer.');
      }

      const mimeType = actualFormat === 'mp4' ? 'video/mp4' : 'video/webm';
      const blob = new Blob([buffer], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(0, 10);
      const fileName = `silicon-lab-${settings.templateId}-${width}x${height}-${fps}fps-${stamp}.${actualFormat}`;
      const renderElapsedSec = Number(((performance.now() - startedAt) / 1000).toFixed(2));

      onProgress({
        phase: 'completed',
        currentFrame: totalFrames,
        totalFrames,
        progressPct: 100,
        elapsedSec: renderElapsedSec,
        etaSec: 0,
        message: 'Export complete',
      });

      return {
        blob,
        url,
        fileName,
        mimeType,
        format: actualFormat,
        width,
        height,
        fps,
        durationSec,
        totalFrames,
        hasAudio: Boolean(audioSource && renderedAudio),
        byteSize: blob.size,
        engine: 'mediabunny-webcodecs',
        renderElapsedSec,
      };
    }

    // ------------------------------------------------------------------
    // FALLBACK PATH: Canvas.captureStream + MediaRecorder (Real-Time)
    // ------------------------------------------------------------------
    if (!caps.mediaRecorderSupported || typeof compositeCanvas.captureStream !== 'function') {
      throw new Error('Neither WebCodecs nor MediaRecorder is supported in this browser.');
    }

    const canvasStream = compositeCanvas.captureStream(fps);
    let liveAudioCtx: AudioContext | null = null;
    let audioBufferNode: AudioBufferSourceNode | null = null;
    let hasFallbackAudio = false;
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    if (wantsAudio && caps.audioContextSupported && typeof AudioContext !== 'undefined') {
      try {
        const renderedAudio = await renderOfflineSoundtrack({
          durationSec,
          sampleRate: 48000,
          timelineA,
          timelineB,
          storyboard,
          mapVideoTimeToSimTime: (vt) => evaluateStoryboardAtTime(storyboard, vt).simTimeSec,
          enableFanAudio: settings.enableFanAudio,
          enableSfx: settings.enableSfx,
          enableBgm: settings.enableBgm,
          bgmTrack: settings.bgmTrack,
          enableNarration: settings.enableNarration,
          locale: settings.locale,
          levels: {
            bgm: settings.bgmVolume,
            cinematicSfx: settings.sfxVolume,
            fan: settings.fanVolume,
            narration: settings.narrationVolume,
          },
        });
        liveAudioCtx = new AudioContext({ sampleRate: 48000 });
        const dest = liveAudioCtx.createMediaStreamDestination();
        audioBufferNode = liveAudioCtx.createBufferSource();
        audioBufferNode.buffer = renderedAudio;
        audioBufferNode.connect(dest);
        tracks.push(...dest.stream.getAudioTracks());
        hasFallbackAudio = dest.stream.getAudioTracks().length > 0;
      } catch {
        hasFallbackAudio = false;
      }
    }

    const combinedStream = new MediaStream(tracks);
    const mimeType = hasFallbackAudio
      ? MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : MediaRecorder.isTypeSupported('video/webm')
            ? 'video/webm'
            : 'video/mp4'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : 'video/mp4';

    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: Math.round(settings.bitrateMbps * 1_000_000),
    });

    const finishedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = () => reject(new Error('MediaRecorder encoding failed.'));
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    });

    try {
      recorder.start(250);
      audioBufferNode?.start(0);
      const recStart = performance.now();
      while (true) {
        if (signal?.aborted) {
          recorder.stop();
          throw new DOMException('Video export canceled', 'AbortError');
        }
        const elapsedSec = (performance.now() - recStart) / 1000;
        const clampedSec = Math.min(durationSec, elapsedSec);
        const { segment, simTimeSec } = evaluateStoryboardAtTime(storyboard, clampedSec);
        const snapA = getStateAtTime(timelineA, simTimeSec);
        const snapB = timelineB ? getStateAtTime(timelineB, simTimeSec) : null;
        if (stage3D.hasWebGL) {
          stage3D.renderAtTime(
            clampedSec,
            snapA,
            snapB,
            segment.kind,
            segment.insideFocus ?? storyboard.dominantFocus,
          );
        }
        renderCompositeVideoFrame({
          ctx,
          width,
          height,
          videoSec: clampedSec,
          settings,
          storyboard,
          timelineA,
          timelineB,
          canvas3D: stage3D.hasWebGL ? stage3D.canvas : null,
          siteUrl,
        });
        const frameIdx = Math.min(totalFrames, Math.round(clampedSec * fps));
        onProgress({
          phase: 'encoding_frames',
          currentFrame: frameIdx,
          totalFrames,
          progressPct: Number(Math.min(98, (clampedSec / durationSec) * 98).toFixed(1)),
          elapsedSec: Number(elapsedSec.toFixed(1)),
          etaSec: Number(Math.max(0, durationSec - elapsedSec).toFixed(1)),
          message: `Real-time fallback capture ${clampedSec.toFixed(1)}s / ${durationSec}s`,
        });
        if (elapsedSec >= durationSec) break;
        await new Promise((r) => setTimeout(r, Math.max(12, Math.floor(1000 / fps))));
      }

      recorder.stop();
      const blob = await finishedPromise;
      const url = URL.createObjectURL(blob);
      const actualFormat = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const stamp = new Date().toISOString().slice(0, 10);
      const renderElapsedSec = Number(((performance.now() - startedAt) / 1000).toFixed(2));

      onProgress({
        phase: 'completed',
        currentFrame: totalFrames,
        totalFrames,
        progressPct: 100,
        elapsedSec: renderElapsedSec,
        etaSec: 0,
        message: 'Real-time fallback capture complete',
      });

      return {
        blob,
        url,
        fileName: `silicon-lab-${settings.templateId}-${width}x${height}-${fps}fps-${stamp}.${actualFormat}`,
        mimeType,
        format: actualFormat,
        width,
        height,
        fps,
        durationSec,
        totalFrames,
        hasAudio: hasFallbackAudio,
        byteSize: blob.size,
        engine: 'mediarecorder-fallback',
        renderElapsedSec,
      };
    } finally {
      try {
        audioBufferNode?.stop();
      } catch {
        // Ignore if not started or already ended
      }
      if (liveAudioCtx && liveAudioCtx.state !== 'closed') {
        void liveAudioCtx.close();
      }
      for (const track of combinedStream.getTracks()) {
        track.stop();
      }
    }
  } finally {
    stage3D.dispose();
    compositeCanvas.width = 0;
    compositeCanvas.height = 0;
  }
}
