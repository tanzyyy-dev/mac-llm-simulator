import { useEffect, useRef } from 'react';
import type { Locale } from '@/types';
import type { MultimodalProgressState } from '@/sim';

interface Props {
  multimodal: MultimodalProgressState;
  locale: Locale;
}

/**
 * Procedural Canvas2D visualization for non-LLM local AI categories
 * (Image Diffusion Denoising, Video Frame Render, Music Spectrogram, Audio ASR/TTS, Embeddings).
 * Explicitly marked as a conceptual visual simulation, never claiming live model output quality.
 */
export function MultimodalPreviewCanvas({ multimodal, locale }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const p = Math.min(1, Math.max(0, multimodal.progress));

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090D14';
    ctx.fillRect(0, 0, w, h);

    if (multimodal.category === 'image_generation') {
      // Progressive procedural denoising: geometric Apple-inspired architectural art emerging from noise
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(0.55, '#1D4ED8');
      grad.addColorStop(1, '#0891B2');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Stylized clean landscape / monolith geometry sharpening with progress
      ctx.save();
      ctx.globalAlpha = 0.25 + p * 0.75;
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.32, 34 + p * 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0B1120';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w * 0.28, h * 0.44);
      ctx.lineTo(w * 0.56, h * 0.72);
      ctx.lineTo(w * 0.82, h * 0.36);
      ctx.lineTo(w, h * 0.65);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Deterministic noise overlay that fades smoothly as diffusion steps complete
      const noiseAlpha = Math.pow(1 - p, 1.35);
      if (noiseAlpha > 0.02) {
        const block = Math.max(2, Math.round((1 - p) * 14));
        let seed = 1337 + multimodal.step * 31;
        for (let y = 0; y < h; y += block) {
          for (let x = 0; x < w; x += block) {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            const lum = (seed >>> 24) & 255;
            ctx.fillStyle = `rgba(${lum},${lum},${Math.min(255, lum + 25)},${(noiseAlpha * 0.88).toFixed(2)})`;
            ctx.fillRect(x, y, block, block);
          }
        }
      }
    } else if (multimodal.category === 'video_generation') {
      // Animated motion frame grid & filmstrip indicator
      const t = p * Math.PI * 4;
      const grad = ctx.createRadialGradient(
        w * (0.3 + 0.4 * Math.sin(t * 0.5)),
        h * 0.45,
        12,
        w * 0.5,
        h * 0.5,
        w * 0.65,
      );
      grad.addColorStop(0, '#7C3AED');
      grad.addColorStop(0.5, '#1E3A8A');
      grad.addColorStop(1, '#090D14');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Orbiting procedural geometric frame preview
      ctx.strokeStyle = 'rgba(56,189,248,0.75)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, 70 + i * 24, 28 + i * 10, t * 0.25 + i * 0.6, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Filmstrip progress ticks at bottom
      const total = Math.min(24, Math.max(8, multimodal.totalFrames));
      const done = Math.round(total * p);
      const barW = (w - 32) / total;
      for (let i = 0; i < total; i++) {
        ctx.fillStyle = i < done ? '#22D3EE' : 'rgba(148,163,184,0.22)';
        ctx.fillRect(16 + i * barW, h - 18, barW - 3, 8);
      }
    } else if (multimodal.category === 'music_generation' || multimodal.category === 'audio_speech') {
      // Waveform + Spectrogram hybrid visualization
      const cols = 48;
      const colW = (w - 24) / cols;
      const activeCols = Math.round(cols * p);
      for (let i = 0; i < cols; i++) {
        const energy =
          0.22 +
          0.55 * Math.abs(Math.sin(i * 0.43 + 1.1) * Math.cos(i * 0.19)) +
          0.2 * Math.abs(Math.sin(i * 1.17));
        const barH = energy * (h - 46);
        const x = 12 + i * colW;
        const y = h / 2 - barH / 2;
        ctx.fillStyle =
          i < activeCols
            ? multimodal.category === 'music_generation'
              ? `hsl(${165 + (i / cols) * 85}, 85%, 56%)`
              : '#38BDF8'
            : 'rgba(148,163,184,0.18)';
        ctx.fillRect(x, y, Math.max(2, colW - 2), barH);
      }
    } else {
      // Embedding / Reranking Batch Vector Matrix
      const cols = 16;
      const rows = 6;
      const cellW = (w - 24) / cols;
      const cellH = (h - 32) / rows;
      const filled = Math.round(cols * rows * p);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const active = idx < filled;
          ctx.fillStyle = active
            ? `rgba(99, 102, 241, ${(0.35 + ((idx * 37) % 10) * 0.06).toFixed(2)})`
            : 'rgba(148,163,184,0.12)';
          ctx.fillRect(12 + c * cellW, 14 + r * cellH, cellW - 3, cellH - 3);
        }
      }
    }

    // Subtle overlay label
    ctx.fillStyle = 'rgba(9,13,20,0.78)';
    ctx.fillRect(8, 8, w - 16, 22);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    const caption =
      multimodal.category === 'image_generation'
        ? `STEP ${multimodal.step}/${multimodal.totalSteps} · ${multimodal.resolutionLabel ?? '1024×1024'}`
        : multimodal.category === 'video_generation'
          ? `FRAME ${multimodal.framesDone}/${multimodal.totalFrames} · ${multimodal.resolutionLabel ?? '832×480'}`
          : multimodal.category === 'music_generation' || multimodal.category === 'audio_speech'
            ? `${multimodal.audioGenSec.toFixed(1)}s / ${multimodal.audioTargetSec}s${multimodal.rtf ? ` · ${multimodal.rtf.toFixed(2)}× RT` : ''}`
            : `DOCS ${multimodal.docsDone}/${multimodal.totalDocs} VECTORIZED`;
    ctx.fillText(caption, 14, 23);
  }, [multimodal]);

  return (
    <div className="space-y-1.5">
      <canvas
        ref={canvasRef}
        width={420}
        height={160}
        className="w-full rounded-lg border border-white/10 bg-[#090D14]"
      />
      <div className="flex items-center justify-between text-xs text-zinc-400">
        <span>
          {locale === 'ja'
            ? '※ 模式的シミュレーション映像（実モデル生成品質の再現ではありません）'
            : 'Conceptual visual simulation (not actual model output quality)'}
        </span>
        <span className="font-mono text-cyan-400">{Math.round(multimodal.progress * 100)}%</span>
      </div>
    </div>
  );
}
