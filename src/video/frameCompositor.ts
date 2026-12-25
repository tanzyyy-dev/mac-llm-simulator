import type { SimulationTimeline, TelemetrySnapshot } from '@/sim';
import { getStateAtTime, sliceStreamedTextByTokens } from '@/sim';
import { formatPrice } from '@/utils/formatters';
import { evaluateStoryboardAtTime } from './director';
import type { VideoExportSettings, VideoStoryboard } from './types';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
  maxLines: number,
): number {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let cur = '';
    for (const ch of Array.from(para)) {
      if (ctx.measureText(cur + ch).width > maxW && cur.length > 0) {
        lines.push(cur);
        cur = ch;
        if (lines.length >= maxLines) break;
      } else {
        cur += ch;
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    if (lines.length >= maxLines) break;
  }
  lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineH);
  });
  return lines.length;
}

function getStreamedPreviewText(tl: SimulationTimeline, snap: TelemetrySnapshot, locale: 'ja' | 'en'): string {
  const step = tl.agentSteps[snap.activeStepIndex];
  if (!step) return '';
  if (step.isToolStep && step.terminalLines?.length) {
    return step.terminalLines.join('\n');
  }
  const full = locale === 'ja' ? step.streamTextJa : step.streamTextEn;
  const stepTarget = Math.max(1, step.outputTokens);
  // Estimate tokens within current step
  let priorTokens = 0;
  for (let i = 0; i < snap.activeStepIndex; i++) {
    priorTokens += tl.agentSteps[i]?.outputTokens ?? 0;
  }
  const stepTokens = Math.max(0, snap.tokensGenerated - priorTokens);
  return sliceStreamedTextByTokens(full, stepTokens, stepTarget, locale);
}

function drawSparkline(
  ctx: CanvasRenderingContext2D,
  values: number[],
  maxVal: number,
  x: number,
  y: number,
  w: number,
  h: number,
  strokeColor: string,
): void {
  if (values.length < 2) return;
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(2, h * 0.04);
  ctx.beginPath();
  values.forEach((v, i) => {
    const px = x + (i / (values.length - 1)) * w;
    const py = y + h - Math.min(1, Math.max(0, v / Math.max(1, maxVal))) * h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();
}

export interface CompositeFrameParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  videoSec: number;
  settings: VideoExportSettings;
  storyboard: VideoStoryboard;
  timelineA: SimulationTimeline;
  timelineB?: SimulationTimeline | null;
  canvas3D?: HTMLCanvasElement | null;
  siteUrl: string;
}

/**
 * Pure deterministic Canvas2D + 3D broadcast frame compositor.
 * Supports bespoke layouts for 16:9, 9:16 (SNS safe zones), and 1:1 across all 5 templates.
 * Used identically by Video Studio live preview AND Mediabunny frame-by-frame exporter.
 */
export function renderCompositeVideoFrame(params: CompositeFrameParams): void {
  const { ctx, width: W, height: H, videoSec, settings, storyboard, timelineA, timelineB, canvas3D, siteUrl } =
    params;
  const isJa = settings.locale === 'ja';
  const isVertical = settings.aspectRatio === '9:16';
  const isSquare = settings.aspectRatio === '1:1';
  const isLight = settings.background === 'silver_gallery';
  const scale = Math.min(W, H) / 1080;

  const { segment, segmentProgress, simTimeSec } = evaluateStoryboardAtTime(storyboard, videoSec);
  const snapA = getStateAtTime(timelineA, simTimeSec);
  const snapB = timelineB ? getStateAtTime(timelineB, simTimeSec) : null;

  // Palette
  const bgTop = isLight ? '#F5F7FA' : settings.background === 'graphite_lab' ? '#10141F' : '#060911';
  const bgBot = isLight ? '#E2E8F0' : settings.background === 'graphite_lab' ? '#090C13' : '#0B1220';
  const cardBg = isLight ? 'rgba(255,255,255,0.9)' : 'rgba(13,18,29,0.86)';
  const cardBorder = isLight ? 'rgba(15,23,42,0.12)' : 'rgba(148,163,184,0.22)';
  const fgMain = isLight ? '#0F172A' : '#F8FAFC';
  const fgMuted = isLight ? '#475569' : '#94A3B8';
  const accentA = '#38BDF8';
  const accentB = '#A78BFA';

  // 1. Studio Gradient Backdrop + Subtle Engineering Grid
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, bgTop);
  bgGrad.addColorStop(1, bgBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.035)' : 'rgba(148,163,184,0.045)';
  ctx.lineWidth = 1;
  const gridStep = Math.round(72 * scale);
  for (let gx = 0; gx < W; gx += gridStep) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 0; gy < H; gy += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }
  ctx.restore();

  // 2. 3D Hardware Stage Layer (1:1 aspect-preserving draw; camera shifts rigs cleanly into upper showcase band!)
  if (canvas3D) {
    ctx.save();
    const isHeroScene =
      segment.kind === 'intro' || segment.kind === 'outro' || segment.kind === 'workload';
    ctx.globalAlpha = isHeroScene ? 1 : 0.92;
    ctx.drawImage(canvas3D, 0, 0, W, H);
    ctx.restore();
  }

  // Safe zone padding (protects TikTok/Shorts right-side icons & bottom caption bar in 9:16!)
  const padX = Math.round((isVertical ? 56 : 64) * scale);
  const padRight = Math.round((isVertical ? 118 : 64) * scale);
  const padTop = Math.round((isVertical ? 110 : 48) * scale);
  const footerH = Math.round((isVertical ? 118 : 64) * scale);
  const safeBottomY = H - footerH - Math.round((isVertical ? 110 : 18) * scale);
  const contentW = W - padX - padRight;

  // 3. Top Broadcast Header Bar (Brand + Scene Tag + Simulated Badge + Live Clock)
  const headerH = Math.round(52 * scale);
  ctx.save();
  // Brand pill
  if (settings.showWatermark) {
    ctx.fillStyle = '#2563EB';
    roundRect(ctx, padX, padTop, Math.round(18 * scale), Math.round(18 * scale), Math.round(4 * scale));
    ctx.fill();
    ctx.fillStyle = fgMain;
    ctx.font = `700 ${Math.round(22 * scale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText('SILICON LAB', padX + Math.round(28 * scale), padTop + Math.round(17 * scale));
  }

  // Mandatory "SIMULATED PERFORMANCE · NOT A REAL BENCHMARK" top-right badge
  const simBadgeText =
    storyboard.timeScaleFactor > 1.15 && segment.kind === 'live_exec'
      ? `SIMULATED · ${storyboard.timeScaleFactor.toFixed(1)}× SPEED · NOT A REAL BENCHMARK`
      : 'SIMULATED PERFORMANCE · NOT A REAL BENCHMARK';
  ctx.font = `700 ${Math.round(15 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const badgeW = ctx.measureText(simBadgeText).width + Math.round(28 * scale);
  const badgeX = W - padRight - badgeW;
  ctx.fillStyle = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(15,23,42,0.82)';
  ctx.strokeStyle = 'rgba(56,189,248,0.45)';
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  roundRect(ctx, badgeX, padTop - Math.round(8 * scale), badgeW, Math.round(32 * scale), Math.round(6 * scale));
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isLight ? '#0369A1' : '#7DD3FC';
  ctx.fillText(simBadgeText, badgeX + Math.round(14 * scale), padTop + Math.round(14 * scale));
  ctx.restore();

  // 4. Scene Title & Subtitle Strip (with subtle fade-in transition on segment entry)
  const entryAlpha = Math.min(1, segmentProgress * 5.5);
  const titleY = padTop + headerH + Math.round(16 * scale);
  ctx.save();
  ctx.globalAlpha = entryAlpha;
  const sceneTitle =
    settings.customTitle && segment.kind === 'intro'
      ? settings.customTitle
      : isJa
        ? segment.titleJa
        : segment.title;
  ctx.fillStyle = fgMain;
  ctx.font = `700 ${Math.round((isVertical ? 38 : 40) * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
  ctx.fillText(sceneTitle, padX, titleY);

  if (settings.showCaptions) {
    ctx.fillStyle = fgMuted;
    ctx.font = `500 ${Math.round((isVertical ? 22 : 21) * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
    const cap = isJa ? segment.captionJa : segment.caption;
    drawWrappedText(ctx, cap, padX, titleY + Math.round(34 * scale), contentW, Math.round(28 * scale), 2);
  }
  ctx.restore();

  // 5. Scene-Specific Main Visual Composition (leaves upper 3D hardware window unobstructed!)
  const reserve3D =
    segment.kind === 'intro' || segment.kind === 'outro' || segment.kind === 'workload'
      ? 0
      : Math.round((isVertical ? 260 : 210) * scale);
  const bodyTopY = titleY + Math.round((settings.showCaptions ? 84 : 42) * scale) + reserve3D;
  const bodyH = Math.max(200, safeBottomY - bodyTopY);

  const machines: Array<{ tl: SimulationTimeline; snap: TelemetrySnapshot; accent: string; tag: string }> =
    timelineB && snapB
      ? [
          { tl: timelineA, snap: snapA, accent: accentA, tag: 'MAC A' },
          { tl: timelineB, snap: snapB, accent: accentB, tag: 'MAC B' },
        ]
      : [{ tl: timelineA, snap: snapA, accent: accentA, tag: 'VIRTUAL MAC' }];

  const drawMachinePanel = (
    m: (typeof machines)[number],
    x: number,
    y: number,
    w: number,
    h: number,
    mode: 'specs' | 'live' | 'telemetry' | 'verdict',
  ) => {
    ctx.save();
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = m.snap.phase === 'oom_failed' ? '#EF4444' : cardBorder;
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    roundRect(ctx, x, y, w, h, Math.round(14 * scale));
    ctx.fill();
    ctx.stroke();

    // Top accent bar
    ctx.fillStyle = m.snap.phase === 'oom_failed' ? '#EF4444' : m.accent;
    ctx.fillRect(x + Math.round(16 * scale), y, Math.round(92 * scale), Math.round(4 * scale));

    const ix = x + Math.round(24 * scale);
    const iw = w - Math.round(48 * scale);
    let cy = y + Math.round(36 * scale);

    // Machine title + price
    const shortName = isJa ? m.tl.macFamily.nameJa : m.tl.macFamily.name;
    ctx.fillStyle = m.accent;
    ctx.font = `700 ${Math.round(15 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(
      `${m.tag} · ${m.tl.soc.shortName} · ${m.tl.config.memoryGiB}GB · ${m.tl.soc.memoryBandwidthGBs} GB/s`,
      ix,
      cy,
    );

    cy += Math.round(32 * scale);
    ctx.fillStyle = fgMain;
    ctx.font = `700 ${Math.round(26 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
    ctx.fillText(shortName.slice(0, 32), ix, cy);

    const priceStr = formatPrice(
      m.tl.config.priceUsd,
      m.tl.config.priceJpy,
      settings.currency,
      settings.locale,
    );
    ctx.font = `700 ${Math.round(24 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const pw = ctx.measureText(priceStr).width;
    ctx.fillStyle = fgMain;
    ctx.fillText(priceStr, x + w - Math.round(24 * scale) - pw, cy);

    cy += Math.round(26 * scale);

    if (mode === 'specs') {
      const rows: Array<[string, string]> = [
        [isJa ? 'チップ' : 'SoC', m.tl.soc.name],
        [isJa ? 'ユニファイドメモリ' : 'Unified Memory', `${m.tl.config.memoryGiB} GiB (GPU limit ${m.tl.workloadResult.memory.gpuWorkingSetLimitGiB.toFixed(0)} GiB)`],
        [isJa ? 'メモリ帯域幅' : 'Bandwidth', `${m.tl.soc.memoryBandwidthGBs} GB/s`],
        [isJa ? '冷却方式' : 'Cooling', m.tl.macFamily.hasFan ? (isJa ? 'アクティブ冷却ファン' : 'Active Fan Cooling') : (isJa ? 'ファンレス（0 RPM 無音）' : 'Fanless (Silent)')],
        [isJa ? '推定生成速度' : 'Est. Decode', m.tl.summary.avgDecodeTokSec ? `~${m.tl.summary.avgDecodeTokSec} tok/s` : 'Unknown / OOM'],
      ];
      rows.forEach(([k, v]) => {
        cy += Math.round(34 * scale);
        ctx.fillStyle = fgMuted;
        ctx.font = `500 ${Math.round(17 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
        ctx.fillText(k, ix, cy);
        ctx.fillStyle = fgMain;
        ctx.font = `600 ${Math.round(18 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const vw = ctx.measureText(v).width;
        ctx.fillText(v, x + w - Math.round(24 * scale) - vw, cy);
      });
    } else if (mode === 'live') {
      // Phase + Speed + Progress Bar
      const phaseText = isJa ? m.snap.phaseLabelJa : m.snap.phaseLabel;
      const speedText =
        m.snap.phase === 'oom_failed'
          ? 'OOM FAILED'
          : m.snap.phase === 'completed'
            ? `${isJa ? '完了' : 'DONE'} ${m.tl.totalDurationSec.toFixed(1)}s`
            : m.snap.currentDecodeTokSec
              ? `${m.snap.currentDecodeTokSec.toFixed(1)} tok/s`
              : `${Math.round(m.snap.taskProgress * 100)}%`;

      cy += Math.round(12 * scale);
      ctx.fillStyle = m.snap.phase === 'oom_failed' ? '#EF4444' : m.snap.phase === 'completed' ? '#10B981' : fgMuted;
      ctx.font = `600 ${Math.round(17 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(phaseText, ix, cy);

      ctx.font = `700 ${Math.round(24 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle = m.snap.phase === 'oom_failed' ? '#EF4444' : m.accent;
      const sw = ctx.measureText(speedText).width;
      ctx.fillText(speedText, x + w - Math.round(24 * scale) - sw, cy);

      // Progress Bar
      cy += Math.round(16 * scale);
      const barH = Math.round(14 * scale);
      ctx.fillStyle = isLight ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.1)';
      roundRect(ctx, ix, cy, iw, barH, Math.round(7 * scale));
      ctx.fill();
      ctx.fillStyle =
        m.snap.phase === 'oom_failed' ? '#EF4444' : m.snap.phase === 'completed' ? '#10B981' : m.accent;
      roundRect(ctx, ix, cy, Math.max(barH, iw * m.snap.taskProgress), barH, Math.round(7 * scale));
      ctx.fill();

      // Live Streaming Terminal / Output Preview Box
      cy += Math.round(28 * scale);
      const termH = Math.max(Math.round(90 * scale), y + h - cy - Math.round(68 * scale));
      ctx.fillStyle = isLight ? 'rgba(15,23,42,0.06)' : 'rgba(4,7,13,0.88)';
      roundRect(ctx, ix, cy, iw, termH, Math.round(8 * scale));
      ctx.fill();

      const streamText =
        m.snap.phase === 'oom_failed'
          ? (isJa ? m.tl.summary.failedReasonJa : m.tl.summary.failedReason) || 'Metal GPU OOM'
          : getStreamedPreviewText(m.tl, m.snap, settings.locale) ||
            (isJa ? 'モデルロード / 処理待機中…' : 'Loading weights / preparing prompt…');

      ctx.fillStyle = m.snap.phase === 'oom_failed' ? '#FCA5A5' : isLight ? '#1E293B' : '#E2E8F0';
      ctx.font = `500 ${Math.round(16 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const maxLines = Math.max(3, Math.floor((termH - Math.round(24 * scale)) / Math.round(23 * scale)));
      drawWrappedText(ctx, streamText, ix + Math.round(14 * scale), cy + Math.round(26 * scale), iw - Math.round(28 * scale), Math.round(23 * scale), maxLines);

      // Compact Bottom Live Telemetry Strip inside card
      const stripY = y + h - Math.round(24 * scale);
      ctx.fillStyle = fgMuted;
      ctx.font = `600 ${Math.round(15 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const memStr = `RAM ${m.snap.memoryUsageGiB.toFixed(1)}/${m.snap.physicalMemoryGiB}G`;
      const swapStr = m.snap.swapUsageGiB > 0.1 ? ` · SWAP ${m.snap.swapUsageGiB.toFixed(1)}G` : '';
      const thermStr = settings.showThermalMetrics ? ` · ${m.snap.temperatureC?.toFixed(0) ?? '—'}°C*` : '';
      const fanStr = m.tl.macFamily.hasFan ? ` · ${m.snap.fanRpm ?? 0}RPM*` : ' · 0RPM';
      const tokStr = `${m.snap.tokensGenerated} tok`;
      ctx.fillText(`${memStr}${swapStr}${thermStr}${fanStr}`, ix, stripY);
      const tw = ctx.measureText(tokStr).width;
      ctx.fillStyle = m.accent;
      ctx.fillText(tokStr, x + w - Math.round(24 * scale) - tw, stripY);
    } else if (mode === 'telemetry') {
      // Memory Breakdown Stacked Bar + Thermal / Power Sparklines
      cy += Math.round(16 * scale);
      ctx.fillStyle = fgMuted;
      ctx.font = `600 ${Math.round(16 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(
        `${isJa ? 'ユニファイドメモリ' : 'Unified Memory'}: ${m.snap.memoryUsageGiB.toFixed(1)} / ${m.snap.physicalMemoryGiB} GiB (${m.snap.memoryPressure.toUpperCase()})`,
        ix,
        cy,
      );
      cy += Math.round(12 * scale);
      const barH = Math.round(20 * scale);
      ctx.fillStyle = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.08)';
      roundRect(ctx, ix, cy, iw, barH, Math.round(6 * scale));
      ctx.fill();

      const segs = [
        { v: m.snap.memoryBreakdown.osGiB + m.snap.memoryBreakdown.residentAppsGiB, c: '#64748B' },
        { v: m.snap.memoryBreakdown.modelWeightsGiB, c: '#3B82F6' },
        { v: m.snap.memoryBreakdown.kvCacheGiB, c: '#22D3EE' },
        { v: m.snap.memoryBreakdown.activationsGiB + m.snap.memoryBreakdown.runtimeOverheadGiB, c: '#8B5CF6' },
        { v: m.snap.swapUsageGiB, c: '#F59E0B' },
      ];
      let bx = ix;
      const denom = Math.max(m.snap.physicalMemoryGiB, m.snap.memoryUsageGiB);
      for (const s of segs) {
        const sw = (s.v / denom) * iw;
        if (sw <= 1) continue;
        ctx.fillStyle = s.c;
        ctx.fillRect(bx, cy, Math.min(iw - (bx - ix), sw), barH);
        bx += sw;
      }

      // Live Thermal & Power Sparklines up to simTimeSec
      cy += Math.round(44 * scale);
      const history = m.tl.snapshots.filter((s) => s.timestampSec <= simTimeSec + 0.1);
      const temps = history.map((s) => s.temperatureC ?? 35);
      const watts = history.map((s) => s.powerWatts ?? 10);

      const sparkH = Math.max(Math.round(58 * scale), (y + h - cy - Math.round(58 * scale)) * 0.45);
      if (settings.showThermalMetrics) {
        ctx.fillStyle = '#F59E0B';
        ctx.font = `600 ${Math.round(16 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(
          `${isJa ? '概念温度' : 'Conceptual Temp'}: ${m.snap.temperatureC?.toFixed(1) ?? '—'}°C · Fan: ${m.snap.fanRpm ?? 0} RPM`,
          ix,
          cy,
        );
        drawSparkline(ctx, temps, 105, ix, cy + Math.round(8 * scale), iw, sparkH, '#F59E0B');
        cy += sparkH + Math.round(28 * scale);
      }
      if (settings.showPowerMetrics) {
        ctx.fillStyle = '#10B981';
        ctx.font = `600 ${Math.round(16 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(
          `${isJa ? '推定電力' : 'Est. Power'}: ${m.snap.powerWatts?.toFixed(1) ?? '—'} W · ${m.snap.energyWh.toFixed(3)} Wh`,
          ix,
          cy,
        );
        drawSparkline(ctx, watts, 200, ix, cy + Math.round(8 * scale), iw, sparkH, '#10B981');
      }
    } else if (mode === 'verdict') {
      const ok = m.tl.summary.completedNormally;
      const isWinner =
        timelineB &&
        ok &&
        (!timelineB.summary.completedNormally ||
          m.tl.totalDurationSec <= Math.min(timelineA.totalDurationSec, timelineB.totalDurationSec) + 0.25);

      cy += Math.round(18 * scale);
      ctx.fillStyle = !ok ? '#EF4444' : isWinner ? '#10B981' : fgMain;
      ctx.font = `800 ${Math.round(44 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(
        ok ? `${m.tl.totalDurationSec.toFixed(1)}s` : isJa ? '実行失敗 (OOM)' : 'OOM FAILED',
        ix,
        cy + Math.round(16 * scale),
      );

      if (isWinner && timelineB) {
        const badge = isJa ? '★ FASTER' : '★ FASTER';
        ctx.font = `700 ${Math.round(16 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const bw = ctx.measureText(badge).width + Math.round(20 * scale);
        ctx.fillStyle = 'rgba(16,185,129,0.2)';
        roundRect(ctx, x + w - Math.round(24 * scale) - bw, cy - Math.round(14 * scale), bw, Math.round(30 * scale), Math.round(6 * scale));
        ctx.fill();
        ctx.fillStyle = '#34D399';
        ctx.fillText(badge, x + w - Math.round(14 * scale) - bw, cy + Math.round(7 * scale));
      }

      cy += Math.round(44 * scale);
      const stats: Array<[string, string]> = [
        [isJa ? 'モデルロード' : 'Model Load', `${m.tl.summary.modelLoadSec.toFixed(2)}s`],
        ['TTFT', m.tl.summary.ttftSec ? `${m.tl.summary.ttftSec.toFixed(2)}s` : '—'],
        [isJa ? '平均生成速度' : 'Avg Decode', m.tl.summary.avgDecodeTokSec ? `${m.tl.summary.avgDecodeTokSec} tok/s` : '—'],
        [isJa ? 'ピークメモリ / スワップ' : 'Peak RAM / Swap', `${m.tl.summary.peakMemoryGiB.toFixed(1)} GiB / ${m.tl.summary.peakSwapGiB.toFixed(1)} GiB`],
        [isJa ? '積算電力量 (概念)' : 'Energy (Conceptual)', `${m.tl.summary.totalEnergyWh.toFixed(3)} Wh`],
      ];
      stats.forEach(([k, v]) => {
        cy += Math.round(30 * scale);
        ctx.fillStyle = fgMuted;
        ctx.font = `500 ${Math.round(16 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
        ctx.fillText(k, ix, cy);
        ctx.fillStyle = fgMain;
        ctx.font = `600 ${Math.round(17 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const vw = ctx.measureText(v).width;
        ctx.fillText(v, x + w - Math.round(24 * scale) - vw, cy);
      });
    }

    ctx.restore();
  };

  if (segment.kind === 'intro') {
    // Showcase clean floating lower-third machine cards over 3D hero hardware
    const stripH = Math.round((isVertical ? 140 : 122) * scale);
    const stripY = safeBottomY - stripH;
    const gap = Math.round(24 * scale);
    if (machines.length === 2 && !isVertical) {
      const cw = (contentW - gap) / 2;
      machines.forEach((m, i) => {
        const cx = padX + i * (cw + gap);
        ctx.fillStyle = cardBg;
        ctx.strokeStyle = m.accent;
        ctx.lineWidth = Math.max(1.5, 2 * scale);
        roundRect(ctx, cx, stripY, cw, stripH, Math.round(14 * scale));
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = m.accent;
        ctx.font = `700 ${Math.round(15 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(m.tag, cx + Math.round(22 * scale), stripY + Math.round(32 * scale));
        ctx.fillStyle = fgMain;
        ctx.font = `700 ${Math.round(26 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
        ctx.fillText(isJa ? m.tl.macFamily.nameJa : m.tl.macFamily.name, cx + Math.round(22 * scale), stripY + Math.round(68 * scale));
        ctx.fillStyle = fgMuted;
        ctx.font = `600 ${Math.round(18 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(
          `${m.tl.soc.shortName} · ${m.tl.config.memoryGiB}GB · ${formatPrice(m.tl.config.priceUsd, m.tl.config.priceJpy, settings.currency, settings.locale)}`,
          cx + Math.round(22 * scale),
          stripY + Math.round(102 * scale),
        );
      });
    } else {
      const cardH = Math.round((machines.length === 2 ? 120 : 136) * scale);
      machines.forEach((m, i) => {
        const cy = safeBottomY - (machines.length - i) * (cardH + Math.round(14 * scale));
        ctx.fillStyle = cardBg;
        ctx.strokeStyle = m.accent;
        ctx.lineWidth = Math.max(1.5, 2 * scale);
        roundRect(ctx, padX, cy, contentW, cardH, Math.round(14 * scale));
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = m.accent;
        ctx.font = `700 ${Math.round(15 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(`${m.tag} · ${m.tl.soc.shortName} · ${m.tl.config.memoryGiB}GB`, padX + Math.round(22 * scale), cy + Math.round(34 * scale));
        ctx.fillStyle = fgMain;
        ctx.font = `700 ${Math.round(26 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
        ctx.fillText(isJa ? m.tl.macFamily.nameJa : m.tl.macFamily.name, padX + Math.round(22 * scale), cy + Math.round(74 * scale));
      });
    }
  } else if (segment.kind === 'workload') {
    // Centered Workload Specification Card
    const cardH = Math.min(bodyH, Math.round(340 * scale));
    const cardY = bodyTopY + (bodyH - cardH) * 0.45;
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    roundRect(ctx, padX, cardY, contentW, cardH, Math.round(16 * scale));
    ctx.fill();
    ctx.stroke();

    const ix = padX + Math.round(32 * scale);
    let cy = cardY + Math.round(48 * scale);
    ctx.fillStyle = '#38BDF8';
    ctx.font = `700 ${Math.round(16 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(
      `WORKLOAD · ${timelineA.operationalMode.toUpperCase()} MODE · ${timelineA.workloadResult.models.length} MODEL(S)`,
      ix,
      cy,
    );
    timelineA.workloadResult.models.slice(0, 4).forEach((m) => {
      cy += Math.round(48 * scale);
      ctx.fillStyle = fgMain;
      ctx.font = `700 ${Math.round(28 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
      ctx.fillText(m.modelName, ix, cy);
      ctx.fillStyle = fgMuted;
      ctx.font = `600 ${Math.round(18 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(
        `Weights ${m.memory.modelWeightsGiB.toFixed(1)} GiB · Active RAM ${m.memory.totalModelGiB.toFixed(1)} GiB · ${m.performance.confidence.toUpperCase()}`,
        ix,
        cy + Math.round(24 * scale),
      );
      cy += Math.round(14 * scale);
    });
  } else if (segment.kind === 'outro') {
    // Clean Centered Brand Attribution + Scientific Honesty Statement
    const cardH = Math.round(300 * scale);
    const cardY = bodyTopY + (bodyH - cardH) * 0.4;
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = 'rgba(56,189,248,0.45)';
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    roundRect(ctx, padX, cardY, contentW, cardH, Math.round(18 * scale));
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    const cx = padX + contentW / 2;
    ctx.fillStyle = fgMain;
    ctx.font = `800 ${Math.round(48 * scale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText('SILICON LAB', cx, cardY + Math.round(92 * scale));
    ctx.fillStyle = '#38BDF8';
    ctx.font = `600 ${Math.round(22 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(siteUrl.replace(/^https?:\/\//, ''), cx, cardY + Math.round(142 * scale));
    ctx.fillStyle = fgMuted;
    ctx.font = `500 ${Math.round(18 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
    ctx.fillText(
      isJa
        ? 'SIMULATED PERFORMANCE · 実機ベンチマーク計測ではなく推定・概念シミュレーションです'
        : 'SIMULATED PERFORMANCE · NOT A REAL BENCHMARK · Modeled from public specs & physics',
      cx,
      cardY + Math.round(202 * scale),
    );
    ctx.font = `500 ${Math.round(16 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(
      `Data Version: ${timelineA.dataVersion} · Fan Audio: Procedural Conceptual Synthesis`,
      cx,
      cardY + Math.round(242 * scale),
    );
    ctx.textAlign = 'left';
  } else {
    // Specs / Live Execution / Telemetry / Verdict — 2-up Horizontal (16:9 / 1:1) or Vertical Stacked (9:16)
    const panelMode =
      segment.kind === 'specs'
        ? 'specs'
        : segment.kind === 'telemetry'
          ? 'telemetry'
          : segment.kind === 'verdict'
            ? 'verdict'
            : 'live';
    const gap = Math.round(24 * scale);

    if (machines.length === 2 && !isVertical && !isSquare) {
      const cw = (contentW - gap) / 2;
      drawMachinePanel(machines[0]!, padX, bodyTopY, cw, bodyH, panelMode);
      drawMachinePanel(machines[1]!, padX + cw + gap, bodyTopY, cw, bodyH, panelMode);
    } else if (machines.length === 2) {
      const ch = (bodyH - gap) / 2;
      drawMachinePanel(machines[0]!, padX, bodyTopY, contentW, ch, panelMode);
      drawMachinePanel(machines[1]!, padX, bodyTopY + ch + gap, contentW, ch, panelMode);
    } else {
      drawMachinePanel(machines[0]!, padX, bodyTopY, contentW, bodyH, panelMode);
    }
  }

  // 6. Floating Event Callout Pill cleanly docked in the open 3D stage gap (never colliding with cards!)
  if (segment.kind === 'live_exec') {
    const activeEvent = storyboard.extractedEvents.find(
      (ev) => videoSec >= ev.videoTimestampSec && videoSec <= ev.videoTimestampSec + 2.2,
    );
    if (activeEvent) {
      const evText = `${activeEvent.machineLabel}: ${isJa ? activeEvent.event.titleJa : activeEvent.event.title}`;
      ctx.font = `700 ${Math.round(16 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const tw = ctx.measureText(evText).width + Math.round(28 * scale);
      const tx = padX + (contentW - tw) / 2;
      const ty = bodyTopY - Math.round(44 * scale);
      ctx.fillStyle =
        activeEvent.event.severity === 'error'
          ? 'rgba(220,38,38,0.95)'
          : activeEvent.event.severity === 'warning'
            ? 'rgba(217,119,6,0.95)'
            : 'rgba(14,165,233,0.95)';
      roundRect(ctx, tx, ty, tw, Math.round(32 * scale), Math.round(16 * scale));
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(evText, tx + Math.round(14 * scale), ty + Math.round(21 * scale));
    }
  }

  // 7. Permanent Scientific Honesty & Metadata Footer Bar
  const footY = H - footerH;
  ctx.fillStyle = isLight ? 'rgba(241,245,249,0.94)' : 'rgba(6,9,17,0.94)';
  ctx.fillRect(0, footY, W, footerH);
  ctx.fillStyle = cardBorder;
  ctx.fillRect(0, footY, W, 1);

  const modelSummary = timelineA.workloadResult.models
    .slice(0, 2)
    .map((m) => m.modelName)
    .join(' + ');
  const quantLabel = timelineA.workloadItems[0]?.params.quantization.toUpperCase() ?? '4-BIT';
  const simClockStr = `SIM ${simTimeSec.toFixed(1)}s / ${storyboard.simDurationSec.toFixed(1)}s (${storyboard.timeScaleFactor.toFixed(1)}×)`;

  const footFontPx = Math.round((isVertical ? 14 : 14) * scale);
  ctx.fillStyle = fgMuted;
  ctx.font = `600 ${footFontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  drawWrappedText(
    ctx,
    `${modelSummary} (${quantLabel}) · ${timelineA.summary.confidence.toUpperCase()} · *Temp/Fan Conceptual · Data ${timelineA.dataVersion}`,
    padX,
    footY + Math.round(26 * scale),
    contentW,
    Math.round(20 * scale),
    2,
  );
  ctx.fillStyle = isLight ? '#0369A1' : '#38BDF8';
  ctx.fillText(
    `${simClockStr} · VIDEO ${videoSec.toFixed(1)}s / ${storyboard.durationSec.toFixed(0)}s`,
    padX,
    footY + Math.round((isVertical ? 76 : 50) * scale),
  );

  // Subtle video scrub progress line across bottom edge
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(0, H - Math.round(4 * scale), W * (videoSec / Math.max(0.1, storyboard.durationSec)), Math.round(4 * scale));
}
