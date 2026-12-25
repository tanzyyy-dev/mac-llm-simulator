import type { SimulationTimeline, TelemetrySnapshot } from '@/sim';
import { getStateAtTime, sliceStreamedTextByTokens } from '@/sim';
import { formatPrice } from '@/utils/formatters';
import { evaluateStoryboardAtTime } from './director';
import type { VideoExportSettings, VideoStoryboard } from './types';

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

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

function sanitizeDisplayUrl(rawUrl: string): string {
  const cleaned = rawUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  if (/^(127\.0\.0\.1|localhost|0\.0\.0\.0)(:\d+)?/.test(cleaned)) {
    return 'tanzyyy-dev.github.io/mac-llm-simulator';
  }
  return cleaned;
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

/**
 * Draws lightweight syntax-colored streaming lines + blinking cursor inside Video Studio terminal panels.
 * Shows prior completed step summaries + current active streaming output so the panel always feels alive!
 */
function drawSyntaxStreamTerminal(
  ctx: CanvasRenderingContext2D,
  tl: SimulationTimeline,
  snap: TelemetrySnapshot,
  locale: 'ja' | 'en',
  videoSec: number,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
  isLight: boolean,
): void {
  const isJa = locale === 'ja';
  const padX = Math.round(14 * scale);
  const padY = Math.round(18 * scale);
  const lineH = Math.round(22 * scale);
  const maxW = w - padX * 2;
  const maxVisibleLines = Math.max(4, Math.floor((h - padY * 1.4) / lineH));

  type ColoredLine = { text: string; color: string };
  const allLines: ColoredLine[] = [];

  if (snap.phase === 'oom_failed') {
    const reason = (isJa ? tl.summary.failedReasonJa : tl.summary.failedReason) || 'Metal GPU OOM';
    allLines.push({ text: '✗ METAL GPU ALLOCATION FAILED', color: '#F87171' });
    allLines.push({ text: reason, color: '#FCA5A5' });
  } else {
    // Include compact checkmarks for up to 3 recent completed steps so console builds rich history
    const startIdx = Math.max(0, snap.activeStepIndex - 3);
    for (let i = startIdx; i < snap.activeStepIndex; i++) {
      const prev = tl.agentSteps[i];
      if (!prev) continue;
      const title = isJa ? prev.titleJa : prev.title;
      allLines.push({
        text: `✓ [${i + 1}/${tl.agentSteps.length}] ${title}`,
        color: '#34D399',
      });
    }

    const step = tl.agentSteps[snap.activeStepIndex];
    if (step) {
      const stepHeader = `${step.isToolStep ? '$' : '▸'} [${snap.activeStepIndex + 1}/${tl.agentSteps.length}] ${isJa ? step.titleJa : step.title}`;
      allLines.push({
        text: stepHeader,
        color: step.isToolStep ? '#FBBF24' : '#38BDF8',
      });

      let body = '';
      if (snap.phase === 'model_load') {
        body = isJa
          ? `ウェイト読込中 (${snap.memoryBreakdown.modelWeightsGiB.toFixed(1)} GiB) — SSD ${Math.round(snap.ssdReadMBs)} MB/s`
          : `Loading weights (${snap.memoryBreakdown.modelWeightsGiB.toFixed(1)} GiB) — SSD ${Math.round(snap.ssdReadMBs)} MB/s`;
      } else if (snap.phase === 'prefill') {
        body = isJa
          ? `Prefill 処理中 — Ctx ${snap.contextTokens.toLocaleString()} tok · KV ${snap.memoryBreakdown.kvCacheGiB.toFixed(2)} GiB`
          : `Prefill attention — Ctx ${snap.contextTokens.toLocaleString()} tok · KV ${snap.memoryBreakdown.kvCacheGiB.toFixed(2)} GiB`;
      } else if (step.isToolStep && step.terminalLines?.length) {
        body = step.terminalLines.join('\n');
      } else {
        const full = isJa ? step.streamTextJa : step.streamTextEn;
        let priorTokens = 0;
        for (let i = 0; i < snap.activeStepIndex; i++) {
          priorTokens += tl.agentSteps[i]?.outputTokens ?? 0;
        }
        const stepTokens = Math.max(0, snap.tokensGenerated - priorTokens);
        body = sliceStreamedTextByTokens(full, stepTokens, Math.max(1, step.outputTokens), locale);
      }

      if (body) {
        for (const raw of body.split('\n')) {
          let lineColor = isLight ? '#1E293B' : '#E2E8F0';
          if (raw.trim().startsWith('$') || raw.trim().startsWith('pnpm')) lineColor = '#FBBF24';
          else if (raw.trim().startsWith('+') || raw.includes('PASS') || raw.includes('✓'))
            lineColor = '#34D399';
          else if (raw.trim().startsWith('-') || raw.includes('FAIL') || raw.includes('Error'))
            lineColor = '#F87171';
          else if (/^\s*(function|const|let|if|for|return|export|import|class|sweepExpired)/.test(raw))
            lineColor = '#93C5FD';
          else if (raw.trim().startsWith('//') || raw.trim().startsWith('```'))
            lineColor = '#64748B';

          // Soft wrap long lines cleanly
          let cur = '';
          for (const ch of Array.from(raw)) {
            if (ctx.measureText(cur + ch).width > maxW && cur.length > 0) {
              allLines.push({ text: cur, color: lineColor });
              cur = ch;
            } else {
              cur += ch;
            }
          }
          allLines.push({ text: cur, color: lineColor });
        }
      }
    }
  }

  // Auto-scroll to tail lines like a live IDE terminal!
  const visible = allLines.slice(-maxVisibleLines);
  const blinkOn = Math.floor(videoSec * 3.5) % 2 === 0;
  const showCursor = snap.phase === 'decode' || snap.phase === 'prefill' || snap.phase === 'tool_execution';

  ctx.font = `500 ${Math.round(15 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  visible.forEach((ln, idx) => {
    const isLast = idx === visible.length - 1;
    const drawText = isLast && showCursor && blinkOn ? `${ln.text} ▌` : ln.text;
    ctx.fillStyle = ln.color;
    ctx.fillText(drawText, x + padX, y + padY + idx * lineH);
  });
}

function drawFilledSparkline(
  ctx: CanvasRenderingContext2D,
  values: number[],
  maxVal: number,
  x: number,
  y: number,
  w: number,
  h: number,
  strokeColor: string,
  fillRgba: string,
): void {
  if (values.length < 2) return;
  ctx.save();
  ctx.beginPath();
  values.forEach((v, i) => {
    const px = x + (i / (values.length - 1)) * w;
    const py = y + h - Math.min(1, Math.max(0.04, v / Math.max(1, maxVal))) * h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(2, h * 0.045);
  ctx.stroke();

  // Soft translucent area under curve
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, fillRgba);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fill();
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
 * Broadcast-Grade Deterministic Cinema Video Compositor (Phase 4).
 * Choreographs 9 dramatic narrative beats for Hardware Race & bespoke layouts for
 * all 5 templates across 16:9, 9:16 (SNS safe zones), and 1:1 aspect ratios.
 */
export function renderCompositeVideoFrame(params: CompositeFrameParams): void {
  const {
    ctx,
    width: W,
    height: H,
    videoSec,
    settings,
    storyboard,
    timelineA,
    timelineB,
    canvas3D,
    siteUrl,
  } = params;
  const isJa = settings.locale === 'ja';
  const isVertical = settings.aspectRatio === '9:16';
  const isSquare = settings.aspectRatio === '1:1';
  const isLight = settings.background === 'silver_gallery';
  const scale = Math.min(W, H) / 1080;

  const { segment, segmentProgress, simTimeSec } = evaluateStoryboardAtTime(storyboard, videoSec);
  const snapA = getStateAtTime(timelineA, simTimeSec);
  const snapB = timelineB ? getStateAtTime(timelineB, simTimeSec) : null;
  const easedEntry = easeOutCubic(Math.min(1, segmentProgress * 4.5));

  // Studio Palette — crisp high-contrast architectural obsidian & silver
  const bgTop = isLight ? '#F4F6FA' : settings.background === 'graphite_lab' ? '#0D121D' : '#05080F';
  const bgBot = isLight ? '#DFE5EF' : settings.background === 'graphite_lab' ? '#070A11' : '#090F1C';
  const cardBg = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(10,15,25,0.88)';
  const cardBorder = isLight ? 'rgba(15,23,42,0.14)' : 'rgba(148,163,184,0.22)';
  const fgMain = isLight ? '#0F172A' : '#F8FAFC';
  const fgMuted = isLight ? '#475569' : '#94A3B8';
  const accentA = '#38BDF8';
  const accentB = '#A78BFA';

  // 1. Studio Cyclorama Gradient + Subtle Vignette
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, bgTop);
  bgGrad.addColorStop(1, bgBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle top studio key-light spotlight glow
  const spot = ctx.createRadialGradient(W * 0.5, H * 0.24, W * 0.05, W * 0.5, H * 0.28, W * 0.58);
  spot.addColorStop(0, isLight ? 'rgba(255,255,255,0.55)' : 'rgba(56,189,248,0.08)');
  spot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, W, H);

  // 2. 3D Hardware Stage Layer (1:1 aspect-preserving draw — gleaming PMREM aluminum!)
  if (canvas3D) {
    ctx.save();
    const isHero =
      segment.kind === 'intro' ||
      segment.kind === 'outro' ||
      segment.kind === 'start' ||
      segment.kind === 'workload';
    ctx.globalAlpha = isHero ? 1.0 : 0.96;
    ctx.drawImage(canvas3D, 0, 0, W, H);
    ctx.restore();
  }

  // Soft top-edge studio legibility scrim so editorial titles & badges ALWAYS pop crisply over 3D geometry
  const topScrim = ctx.createLinearGradient(0, 0, 0, Math.round(H * 0.24));
  topScrim.addColorStop(0, isLight ? 'rgba(244,246,250,0.92)' : 'rgba(5,8,15,0.92)');
  topScrim.addColorStop(0.62, isLight ? 'rgba(244,246,250,0.58)' : 'rgba(5,8,15,0.52)');
  topScrim.addColorStop(1, 'rgba(5,8,15,0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, W, Math.round(H * 0.24));

  // Safe zone geometry (protects YouTube Shorts / TikTok UI overlays on 9:16!)
  const padX = Math.round((isVertical ? 54 : 64) * scale);
  const padRight = Math.round((isVertical ? 116 : 64) * scale);
  const padTop = Math.round((isVertical ? 106 : 44) * scale);
  const footerH = Math.round((isVertical ? 114 : 60) * scale);
  const safeBottomY = H - footerH - Math.round((isVertical ? 104 : 18) * scale);
  const contentW = W - padX - padRight;

  // 3. Top Broadcast Header Strip (Wordmark + Permanent Honesty Disclosure)
  const headerH = Math.round(44 * scale);
  ctx.save();
  if (settings.showWatermark) {
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(padX, padTop + Math.round(2 * scale), Math.round(5 * scale), Math.round(20 * scale));
    ctx.fillStyle = fgMain;
    ctx.font = `800 ${Math.round(20 * scale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText('SILICON LAB', padX + Math.round(16 * scale), padTop + Math.round(19 * scale));
  }

  const isRunningScene =
    segment.kind === 'live_exec' || segment.kind === 'inside' || segment.kind === 'finish';
  const simBadgeText =
    storyboard.timeScaleFactor > 1.15 && isRunningScene
      ? `SIMULATED · ${storyboard.timeScaleFactor.toFixed(1)}× UNIFORM SPEED · NOT A REAL BENCHMARK`
      : 'SIMULATED PERFORMANCE · NOT A REAL BENCHMARK';
  ctx.font = `700 ${Math.round(14 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const badgeW = ctx.measureText(simBadgeText).width + Math.round(24 * scale);
  const badgeX = W - padRight - badgeW;
  ctx.fillStyle = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(6,10,18,0.84)';
  ctx.strokeStyle = 'rgba(56,189,248,0.45)';
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  roundRect(ctx, badgeX, padTop - Math.round(6 * scale), badgeW, Math.round(30 * scale), Math.round(5 * scale));
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isLight ? '#0369A1' : '#7DD3FC';
  ctx.fillText(simBadgeText, badgeX + Math.round(12 * scale), padTop + Math.round(14 * scale));
  ctx.restore();

  // 4. Editorial Scene Headline with Smooth Slide-In Motion (except Outro which has centered lockup)
  const titleY = padTop + headerH + Math.round(20 * scale);
  if (segment.kind !== 'outro') {
    ctx.save();
    ctx.globalAlpha = easedEntry;
    const slideOffset = Math.round((1 - easedEntry) * 18 * scale);
    const sceneTitle =
      settings.customTitle && segment.kind === 'intro'
        ? settings.customTitle
        : isJa
          ? segment.titleJa
          : segment.title;

    ctx.fillStyle = fgMain;
    ctx.font = `800 ${Math.round((isVertical ? 36 : segment.kind === 'intro' ? 46 : 36) * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
    ctx.fillText(sceneTitle, padX, titleY + slideOffset);

    if (settings.showCaptions) {
      ctx.fillStyle = fgMuted;
      ctx.font = `500 ${Math.round((isVertical ? 20 : 19) * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
      const cap = isJa ? segment.captionJa : segment.caption;
      drawWrappedText(
        ctx,
        cap,
        padX,
        titleY + Math.round(32 * scale) + slideOffset,
        contentW,
        Math.round(25 * scale),
        2,
      );
    }
    ctx.restore();
  }

  // Reserve clean unobstructed upper window for gleaming 3D Macs during dual-panel scenes
  const reserve3D =
    segment.kind === 'intro' ||
    segment.kind === 'outro' ||
    segment.kind === 'workload' ||
    segment.kind === 'start'
      ? 0
      : Math.round((isVertical ? 260 : 225) * scale);
  const bodyTopY = titleY + Math.round((settings.showCaptions ? 74 : 36) * scale) + reserve3D;
  const bodyH = Math.max(200, safeBottomY - bodyTopY);

  const machines: Array<{ tl: SimulationTimeline; snap: TelemetrySnapshot; accent: string; tag: string }> =
    timelineB && snapB
      ? [
          { tl: timelineA, snap: snapA, accent: accentA, tag: 'MAC A' },
          { tl: timelineB, snap: snapB, accent: accentB, tag: 'MAC B' },
        ]
      : [{ tl: timelineA, snap: snapA, accent: accentA, tag: 'VIRTUAL MAC' }];

  const maxBwGBs = Math.max(
    1,
    timelineA.soc.memoryBandwidthGBs,
    timelineB?.soc.memoryBandwidthGBs ?? 0,
  );
  const maxDurSec = Math.max(
    0.1,
    timelineA.totalDurationSec,
    timelineB?.totalDurationSec ?? 0,
  );

  const drawMachinePanel = (
    m: (typeof machines)[number],
    x: number,
    y: number,
    w: number,
    h: number,
    mode: 'specs' | 'live' | 'inside' | 'finish' | 'verdict',
  ) => {
    ctx.save();
    const isFailed = m.snap.phase === 'oom_failed' || !m.tl.summary.completedNormally;
    const isCompletedNow = m.snap.phase === 'completed';
    const isWinner =
      Boolean(timelineB) &&
      m.tl.summary.completedNormally &&
      (!timelineB!.summary.completedNormally ||
        m.tl.totalDurationSec <= Math.min(timelineA.totalDurationSec, timelineB!.totalDurationSec) + 0.25);

    ctx.fillStyle = cardBg;
    ctx.strokeStyle =
      mode === 'finish' && isCompletedNow && isWinner
        ? '#10B981'
        : m.snap.phase === 'oom_failed'
          ? '#EF4444'
          : cardBorder;
    ctx.lineWidth = Math.max(1.5, (mode === 'finish' && isWinner ? 2.8 : 1.6) * scale);
    roundRect(ctx, x, y, w, h, Math.round(12 * scale));
    ctx.fill();
    ctx.stroke();

    // Precision top accent stripe
    ctx.fillStyle =
      m.snap.phase === 'oom_failed'
        ? '#EF4444'
        : isCompletedNow
          ? '#10B981'
          : m.accent;
    ctx.fillRect(x + Math.round(18 * scale), y, Math.round(88 * scale), Math.round(4 * scale));

    const ix = x + Math.round(24 * scale);
    const iw = w - Math.round(48 * scale);
    let cy = y + Math.round(32 * scale);

    // Sub-header spec kicker
    const shortName = isJa ? m.tl.macFamily.nameJa : m.tl.macFamily.name;
    ctx.fillStyle = m.accent;
    ctx.font = `700 ${Math.round(14 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(
      `${m.tag} · ${m.tl.soc.shortName} · ${m.tl.config.memoryGiB}GB · ${m.tl.soc.memoryBandwidthGBs} GB/s`,
      ix,
      cy,
    );

    cy += Math.round(30 * scale);
    ctx.fillStyle = fgMain;
    ctx.font = `700 ${Math.round(24 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
    ctx.fillText(shortName.slice(0, 32), ix, cy);

    const priceStr = formatPrice(
      m.tl.config.priceUsd,
      m.tl.config.priceJpy,
      settings.currency,
      settings.locale,
    );
    ctx.font = `700 ${Math.round(22 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const pw = ctx.measureText(priceStr).width;
    ctx.fillStyle = fgMain;
    ctx.fillText(priceStr, x + w - Math.round(24 * scale) - pw, cy);

    cy += Math.round(20 * scale);

    if (mode === 'specs') {
      // Visual Memory Bandwidth Bar + Clean 4-Metric Spec Breakdown
      cy += Math.round(14 * scale);
      ctx.fillStyle = fgMuted;
      ctx.font = `600 ${Math.round(14 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(isJa ? 'メモリ帯域幅 (LLM推論のボトルネック)' : 'MEMORY BANDWIDTH', ix, cy);
      const bwLabel = `${m.tl.soc.memoryBandwidthGBs} GB/s`;
      ctx.fillStyle = m.accent;
      ctx.font = `800 ${Math.round(22 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(bwLabel, x + w - Math.round(24 * scale) - ctx.measureText(bwLabel).width, cy + Math.round(2 * scale));

      cy += Math.round(14 * scale);
      const barH = Math.round(14 * scale);
      ctx.fillStyle = isLight ? 'rgba(15,23,42,0.09)' : 'rgba(255,255,255,0.08)';
      roundRect(ctx, ix, cy, iw, barH, Math.round(5 * scale));
      ctx.fill();
      ctx.fillStyle = m.accent;
      const animBw = (m.tl.soc.memoryBandwidthGBs / maxBwGBs) * easedEntry;
      roundRect(ctx, ix, cy, Math.max(barH, iw * animBw), barH, Math.round(5 * scale));
      ctx.fill();

      cy += Math.round(26 * scale);
      const rows: Array<[string, string]> = [
        [isJa ? 'チップ構成' : 'Apple Silicon', m.tl.soc.name],
        [
          isJa ? 'ユニファイドメモリ' : 'Unified Memory',
          `${m.tl.config.memoryGiB} GiB (GPU limit ${m.tl.workloadResult.memory.gpuWorkingSetLimitGiB.toFixed(0)} GiB)`,
        ],
        [
          isJa ? '冷却アーキテクチャ' : 'Cooling',
          m.tl.macFamily.hasFan
            ? isJa
              ? 'アクティブ冷却ファン'
              : 'Active Cooling Fan'
            : isJa
              ? 'ファンレス（0 RPM・無音）'
              : 'Fanless (0 RPM Silent)',
        ],
        [
          isJa ? '推定トークン速度' : 'Est. Decode',
          m.tl.summary.avgDecodeTokSec ? `~${m.tl.summary.avgDecodeTokSec} tok/s` : 'OOM / Unknown',
        ],
      ];
      rows.forEach(([k, v]) => {
        cy += Math.round(34 * scale);
        ctx.fillStyle = fgMuted;
        ctx.font = `500 ${Math.round(16 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
        ctx.fillText(k, ix, cy);
        ctx.fillStyle = fgMain;
        ctx.font = `600 ${Math.round(16 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(v, x + w - Math.round(24 * scale) - ctx.measureText(v).width, cy);
      });
    } else if (mode === 'live' || mode === 'finish') {
      const phaseText = isJa ? m.snap.phaseLabelJa : m.snap.phaseLabel;
      const speedText =
        m.snap.phase === 'oom_failed'
          ? 'OOM FAILED'
          : isCompletedNow
            ? `★ ${isJa ? '完了' : 'DONE'} ${m.tl.totalDurationSec.toFixed(1)}s`
            : m.snap.currentDecodeTokSec
              ? `${m.snap.currentDecodeTokSec.toFixed(1)} tok/s`
              : `${Math.round(m.snap.taskProgress * 100)}%`;

      cy += Math.round(12 * scale);
      ctx.fillStyle =
        m.snap.phase === 'oom_failed' ? '#EF4444' : isCompletedNow ? '#34D399' : fgMuted;
      ctx.font = `600 ${Math.round(16 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(phaseText, ix, cy);

      ctx.font = `800 ${Math.round(25 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle =
        m.snap.phase === 'oom_failed' ? '#EF4444' : isCompletedNow ? '#34D399' : m.accent;
      ctx.fillText(speedText, x + w - Math.round(24 * scale) - ctx.measureText(speedText).width, cy);

      // Animated Progress Bar with glowing tip
      cy += Math.round(14 * scale);
      const barH = Math.round(12 * scale);
      ctx.fillStyle = isLight ? 'rgba(15,23,42,0.09)' : 'rgba(255,255,255,0.08)';
      roundRect(ctx, ix, cy, iw, barH, Math.round(6 * scale));
      ctx.fill();
      const fillW = Math.max(barH, iw * m.snap.taskProgress);
      ctx.fillStyle =
        m.snap.phase === 'oom_failed' ? '#EF4444' : isCompletedNow ? '#10B981' : m.accent;
      roundRect(ctx, ix, cy, fillW, barH, Math.round(6 * scale));
      ctx.fill();

      // Syntax-Highlighted Live Agent Console Box (auto-scrolling, blinking cursor!)
      cy += Math.round(24 * scale);
      const termH = Math.max(Math.round(92 * scale), y + h - cy - Math.round(48 * scale));
      ctx.fillStyle = isLight ? 'rgba(15,23,42,0.05)' : 'rgba(4,7,14,0.9)';
      ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.14)';
      ctx.lineWidth = 1;
      roundRect(ctx, ix, cy, iw, termH, Math.round(8 * scale));
      ctx.fill();
      ctx.stroke();

      drawSyntaxStreamTerminal(
        ctx,
        m.tl,
        m.snap,
        settings.locale,
        videoSec,
        ix,
        cy,
        iw,
        termH,
        scale,
        isLight,
      );

      // Compact Live Telemetry Strip along bottom edge
      const stripY = y + h - Math.round(18 * scale);
      ctx.fillStyle = fgMuted;
      ctx.font = `600 ${Math.round(14 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const memStr = `RAM ${m.snap.memoryUsageGiB.toFixed(1)}/${m.snap.physicalMemoryGiB}G`;
      const swapStr = m.snap.swapUsageGiB > 0.1 ? ` · SWAP ${m.snap.swapUsageGiB.toFixed(1)}G` : '';
      const thermStr = settings.showThermalMetrics ? ` · ${m.snap.temperatureC?.toFixed(0) ?? '—'}°C*` : '';
      const fanStr = m.tl.macFamily.hasFan ? ` · ${m.snap.fanRpm ?? 0}RPM*` : ' · 0RPM Silent';
      const tokStr = `${m.snap.tokensGenerated} tok · ${Math.round(m.snap.taskProgress * 100)}%`;
      ctx.fillText(`${memStr}${swapStr}${thermStr}${fanStr}`, ix, stripY);
      ctx.fillStyle = isCompletedNow ? '#34D399' : m.accent;
      ctx.fillText(tokStr, x + w - Math.round(24 * scale) - ctx.measureText(tokStr).width, stripY);
    } else if (mode === 'inside') {
      // Inside the Machine — Memory Stack + Metal Limit Marker + Filled Thermal/Power Sparklines
      cy += Math.round(14 * scale);
      const limitGiB = m.tl.workloadResult.memory.gpuWorkingSetLimitGiB;
      ctx.fillStyle = m.snap.memoryPressure === 'oom' ? '#F87171' : fgMuted;
      ctx.font = `600 ${Math.round(15 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(
        `${isJa ? 'ユニファイドメモリ' : 'UNIFIED RAM'}: ${m.snap.memoryUsageGiB.toFixed(1)} / ${m.snap.physicalMemoryGiB} GiB (${m.snap.memoryPressure.toUpperCase()})`,
        ix,
        cy,
      );
      const kvStr = `KV ${m.snap.memoryBreakdown.kvCacheGiB.toFixed(2)}G`;
      ctx.fillStyle = '#22D3EE';
      ctx.fillText(kvStr, x + w - Math.round(24 * scale) - ctx.measureText(kvStr).width, cy);

      cy += Math.round(12 * scale);
      const barH = Math.round(22 * scale);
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
      // Dashed Metal GPU Working Set Limit marker
      const limitX = ix + Math.min(1, limitGiB / denom) * iw;
      ctx.save();
      ctx.strokeStyle = '#F8FAFC';
      ctx.setLineDash([4 * scale, 3 * scale]);
      ctx.lineWidth = Math.max(1.5, 2 * scale);
      ctx.beginPath();
      ctx.moveTo(limitX, cy - 3 * scale);
      ctx.lineTo(limitX, cy + barH + 3 * scale);
      ctx.stroke();
      ctx.restore();

      // Sparklines for Conceptual Thermal & Estimated Power
      cy += Math.round(46 * scale);
      const history = m.tl.snapshots.filter((s) => s.timestampSec <= simTimeSec + 0.15);
      const temps = history.map((s) => s.temperatureC ?? 35);
      const watts = history.map((s) => s.powerWatts ?? 10);
      const sparkH = Math.max(Math.round(50 * scale), (y + h - cy - Math.round(56 * scale)) * 0.44);

      if (settings.showThermalMetrics) {
        ctx.fillStyle = '#F59E0B';
        ctx.font = `700 ${Math.round(15 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(
          `${isJa ? '概念ダイ温度' : 'CONCEPTUAL DIE'}: ${m.snap.temperatureC?.toFixed(1) ?? '—'}°C*`,
          ix,
          cy,
        );
        const fanLabel = m.tl.macFamily.hasFan
          ? `FAN ${m.snap.fanRpm ?? 0} RPM*`
          : 'FANLESS · 0 RPM';
        ctx.fillStyle = m.tl.macFamily.hasFan ? '#7DD3FC' : '#94A3B8';
        ctx.fillText(fanLabel, x + w - Math.round(24 * scale) - ctx.measureText(fanLabel).width, cy);
        drawFilledSparkline(
          ctx,
          temps,
          105,
          ix,
          cy + Math.round(8 * scale),
          iw,
          sparkH,
          '#F59E0B',
          'rgba(245,158,11,0.28)',
        );
        cy += sparkH + Math.round(28 * scale);
      }
      if (settings.showPowerMetrics) {
        ctx.fillStyle = '#10B981';
        ctx.font = `700 ${Math.round(15 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(
          `${isJa ? '推定消費電力' : 'EST. POWER'}: ${m.snap.powerWatts?.toFixed(1) ?? '—'} W*`,
          ix,
          cy,
        );
        const whLabel = `${m.snap.energyWh.toFixed(3)} Wh`;
        ctx.fillStyle = fgMain;
        ctx.fillText(whLabel, x + w - Math.round(24 * scale) - ctx.measureText(whLabel).width, cy);
        drawFilledSparkline(
          ctx,
          watts,
          180,
          ix,
          cy + Math.round(8 * scale),
          iw,
          sparkH,
          '#10B981',
          'rgba(16,185,129,0.24)',
        );
      }
    } else if (mode === 'verdict') {
      // Bold Smartphone-Legible Hero Completion Time + Animated Horizontal Comparison Bar
      cy += Math.round(26 * scale);
      const countVal = m.tl.totalDurationSec * easedEntry;
      ctx.fillStyle = isFailed ? '#EF4444' : isWinner ? '#34D399' : fgMain;
      ctx.font = `800 ${Math.round(52 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(
        !isFailed ? `${countVal.toFixed(1)}s` : isJa ? 'OOM 停止' : 'OOM FAILED',
        ix,
        cy + Math.round(16 * scale),
      );

      if (isWinner && timelineB) {
        const badge = isJa ? '★ FASTER' : '★ FASTER';
        ctx.font = `800 ${Math.round(16 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const bw = ctx.measureText(badge).width + Math.round(22 * scale);
        ctx.fillStyle = 'rgba(16,185,129,0.22)';
        roundRect(ctx, x + w - Math.round(24 * scale) - bw, cy - Math.round(18 * scale), bw, Math.round(32 * scale), Math.round(6 * scale));
        ctx.fill();
        ctx.fillStyle = '#34D399';
        ctx.fillText(badge, x + w - Math.round(13 * scale) - bw, cy + Math.round(4 * scale));
      }

      // Animated comparative time bar (shorter = faster!)
      cy += Math.round(34 * scale);
      const barH = Math.round(14 * scale);
      ctx.fillStyle = isLight ? 'rgba(15,23,42,0.09)' : 'rgba(255,255,255,0.08)';
      roundRect(ctx, ix, cy, iw, barH, Math.round(6 * scale));
      ctx.fill();
      ctx.fillStyle = isFailed ? '#EF4444' : isWinner ? '#10B981' : m.accent;
      const frac = Math.min(1, (m.tl.totalDurationSec / maxDurSec) * easedEntry);
      roundRect(ctx, ix, cy, Math.max(barH, iw * frac), barH, Math.round(6 * scale));
      ctx.fill();

      // Compact High-Contrast 2x2 Key Metrics Grid
      cy += Math.round(38 * scale);
      const metrics: Array<[string, string]> = [
        [isJa ? '平均生成速度' : 'Avg Decode', m.tl.summary.avgDecodeTokSec ? `${m.tl.summary.avgDecodeTokSec} tok/s` : '—'],
        ['TTFT / Load', `${m.tl.summary.ttftSec ? m.tl.summary.ttftSec.toFixed(2) + 's' : '—'} / ${m.tl.summary.modelLoadSec.toFixed(1)}s`],
        [isJa ? 'ピークRAM / Swap' : 'Peak RAM / Swap', `${m.tl.summary.peakMemoryGiB.toFixed(1)}G / ${m.tl.summary.peakSwapGiB.toFixed(1)}G`],
        [isJa ? '積算電力 (概念)' : 'Energy (Conceptual)', `${m.tl.summary.totalEnergyWh.toFixed(3)} Wh`],
      ];
      const colW = (iw - Math.round(18 * scale)) / 2;
      metrics.forEach(([label, val], idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const mx = ix + col * (colW + Math.round(18 * scale));
        const my = cy + row * Math.round(52 * scale);
        ctx.fillStyle = fgMuted;
        ctx.font = `600 ${Math.round(13 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
        ctx.fillText(label, mx, my);
        ctx.fillStyle = fgMain;
        ctx.font = `700 ${Math.round(20 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(val, mx, my + Math.round(24 * scale));
      });
    }

    ctx.restore();
  };

  // 5. Scene-Specific Editorial Composition
  if (segment.kind === 'intro') {
    // Gleaming unobstructed 3D reveal + crisp translucent lower-third contender cards
    const stripH = Math.round((isVertical ? 126 : 112) * scale);
    const gap = Math.round(22 * scale);
    if (machines.length === 2 && !isVertical) {
      const stripY = safeBottomY - stripH;
      const cw = (contentW - gap) / 2;
      machines.forEach((m, i) => {
        const cx = padX + i * (cw + gap);
        ctx.save();
        ctx.globalAlpha = easedEntry;
        ctx.fillStyle = cardBg;
        ctx.strokeStyle = m.accent;
        ctx.lineWidth = Math.max(1.5, 2 * scale);
        roundRect(ctx, cx, stripY, cw, stripH, Math.round(12 * scale));
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = m.accent;
        ctx.font = `700 ${Math.round(14 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(`${m.tag} · ${m.tl.soc.shortName} · ${m.tl.soc.memoryBandwidthGBs} GB/s`, cx + Math.round(22 * scale), stripY + Math.round(30 * scale));
        ctx.fillStyle = fgMain;
        ctx.font = `700 ${Math.round(25 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
        ctx.fillText(isJa ? m.tl.macFamily.nameJa : m.tl.macFamily.name, cx + Math.round(22 * scale), stripY + Math.round(64 * scale));
        ctx.fillStyle = fgMuted;
        ctx.font = `600 ${Math.round(17 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(
          `${m.tl.config.memoryGiB}GB Unified Memory · ${formatPrice(m.tl.config.priceUsd, m.tl.config.priceJpy, settings.currency, settings.locale)}`,
          cx + Math.round(22 * scale),
          stripY + Math.round(94 * scale),
        );
        ctx.restore();
      });
    } else {
      const cardH = Math.round((machines.length === 2 ? 114 : 132) * scale);
      machines.forEach((m, i) => {
        const cy = safeBottomY - (machines.length - i) * (cardH + Math.round(14 * scale));
        ctx.save();
        ctx.globalAlpha = easedEntry;
        ctx.fillStyle = cardBg;
        ctx.strokeStyle = m.accent;
        ctx.lineWidth = Math.max(1.5, 2 * scale);
        roundRect(ctx, padX, cy, contentW, cardH, Math.round(12 * scale));
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = m.accent;
        ctx.font = `700 ${Math.round(14 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillText(`${m.tag} · ${m.tl.soc.shortName} · ${m.tl.config.memoryGiB}GB`, padX + Math.round(20 * scale), cy + Math.round(32 * scale));
        ctx.fillStyle = fgMain;
        ctx.font = `700 ${Math.round(25 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
        ctx.fillText(isJa ? m.tl.macFamily.nameJa : m.tl.macFamily.name, padX + Math.round(20 * scale), cy + Math.round(70 * scale));
        ctx.restore();
      });
    }
  } else if (segment.kind === 'workload') {
    // Structured editorial Workload Lockup (NO hollow empty box!)
    const primaryModel = timelineA.workloadResult.models[0];
    const primaryItem = timelineA.workloadItems[0];
    const cardH = Math.round((isVertical ? 360 : 210) * scale);
    const cardY = safeBottomY - cardH;

    ctx.save();
    ctx.globalAlpha = easedEntry;
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = 'rgba(56,189,248,0.45)';
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    roundRect(ctx, padX, cardY, contentW, cardH, Math.round(14 * scale));
    ctx.fill();
    ctx.stroke();

    const ix = padX + Math.round(28 * scale);
    let cy = cardY + Math.round(36 * scale);
    ctx.fillStyle = '#38BDF8';
    ctx.font = `700 ${Math.round(14 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(
      `LOCKED IDENTICAL WORKLOAD · ${timelineA.operationalMode.toUpperCase()} MODE · ${timelineA.workloadResult.models.length} MODEL(S)`,
      ix,
      cy,
    );

    cy += Math.round(44 * scale);
    ctx.fillStyle = fgMain;
    ctx.font = `800 ${Math.round(34 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
    const modelHeadline = timelineA.workloadResult.models
      .slice(0, 2)
      .map((m) => m.modelName)
      .join('  +  ');
    ctx.fillText(modelHeadline, ix, cy);

    // 4 crisp specification tiles inside the workload banner
    const tiles: Array<[string, string]> = [
      [isJa ? '量子化 / 精度' : 'QUANTIZATION', (primaryItem?.params.quantization ?? '4-bit').toUpperCase()],
      [isJa ? '推論バックエンド' : 'BACKEND', (primaryItem?.params.backend ?? 'mlx').toUpperCase()],
      [isJa ? 'ウェイト / 実行RAM' : 'WEIGHTS / ACTIVE', `${primaryModel?.memory.modelWeightsGiB.toFixed(1) ?? '—'}G / ${primaryModel?.memory.totalModelGiB.toFixed(1) ?? '—'}G`],
      [isJa ? 'タスク / 信頼区分' : 'TASK / TIER', `${timelineA.agentSteps.length} Steps · ${timelineA.summary.confidence.toUpperCase()}`],
    ];
    const cols = isVertical ? 2 : 4;
    const tileGap = Math.round(14 * scale);
    const tileW = (contentW - Math.round(56 * scale) - tileGap * (cols - 1)) / cols;
    const tileH = Math.round(68 * scale);
    const tileStartY = cy + Math.round(24 * scale);

    tiles.forEach(([k, v], idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const tx = ix + c * (tileW + tileGap);
      const ty = tileStartY + r * (tileH + tileGap);
      ctx.fillStyle = isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.05)';
      roundRect(ctx, tx, ty, tileW, tileH, Math.round(8 * scale));
      ctx.fill();
      ctx.fillStyle = fgMuted;
      ctx.font = `600 ${Math.round(12 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(k, tx + Math.round(14 * scale), ty + Math.round(24 * scale));
      ctx.fillStyle = fgMain;
      ctx.font = `700 ${Math.round(18 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(v, tx + Math.round(14 * scale), ty + Math.round(50 * scale));
    });
    ctx.restore();
  } else if (segment.kind === 'start') {
    // Crisp Synchronized Launch Ignition Graphic over dramatic 3D dolly-in!
    ctx.save();
    const cx = W / 2;
    const cy = safeBottomY - Math.round((isVertical ? 260 : 120) * scale);
    const countdown = segmentProgress < 0.35 ? '3' : segmentProgress < 0.65 ? '2' : segmentProgress < 0.85 ? '1' : 'GO';
    const isGo = countdown === 'GO';

    ctx.fillStyle = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(6,10,18,0.86)';
    ctx.strokeStyle = isGo ? '#10B981' : '#38BDF8';
    ctx.lineWidth = Math.max(2, 2.5 * scale);
    const boxW = Math.round((isVertical ? 460 : 540) * scale);
    const boxH = Math.round(116 * scale);
    roundRect(ctx, cx - boxW / 2, cy - boxH / 2, boxW, boxH, Math.round(14 * scale));
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = isGo ? '#34D399' : '#38BDF8';
    ctx.font = `800 ${Math.round(48 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(isGo ? 'LAUNCH · t = 0.0s' : `SYNC  ${countdown}`, cx, cy + Math.round(10 * scale));
    ctx.fillStyle = fgMuted;
    ctx.font = `600 ${Math.round(15 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(
      isJa ? '両機種 同一プロンプト・同一クロック同時開始' : 'IDENTICAL PROMPT · SYNCHRONIZED CLOCK',
      cx,
      cy + Math.round(40 * scale),
    );
    ctx.textAlign = 'left';
    ctx.restore();
  } else if (segment.kind === 'outro') {
    // Clean Brand Lockup + Canonical URL + Scientific Honesty Statement
    const cardH = Math.round(280 * scale);
    const cardY = H * 0.5 - cardH * 0.42;
    ctx.save();
    ctx.globalAlpha = easedEntry;
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = 'rgba(56,189,248,0.42)';
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    roundRect(ctx, padX, cardY, contentW, cardH, Math.round(16 * scale));
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    const cx = padX + contentW / 2;
    ctx.fillStyle = fgMain;
    ctx.font = `800 ${Math.round(52 * scale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText('SILICON LAB', cx, cardY + Math.round(88 * scale));
    ctx.fillStyle = '#38BDF8';
    ctx.font = `600 ${Math.round(22 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(sanitizeDisplayUrl(siteUrl), cx, cardY + Math.round(134 * scale));
    ctx.fillStyle = fgMain;
    ctx.font = `600 ${Math.round(18 * scale)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
    ctx.fillText(
      isJa
        ? 'SIMULATED PERFORMANCE · 実機ベンチマークではなく推定シミュレーションです'
        : 'SIMULATED PERFORMANCE · NOT A REAL BENCHMARK',
      cx,
      cardY + Math.round(190 * scale),
    );
    ctx.fillStyle = fgMuted;
    ctx.font = `500 ${Math.round(15 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(
      `Data ${timelineA.dataVersion} · Conceptual Thermal/Fan Synthesis · Unofficial Open Source`,
      cx,
      cardY + Math.round(228 * scale),
    );
    ctx.textAlign = 'left';
    ctx.restore();
  } else {
    // Specs / Live Exec / Inside the Machine / Finish / Verdict
    const panelMode =
      segment.kind === 'specs'
        ? 'specs'
        : segment.kind === 'inside' || segment.kind === 'telemetry'
          ? 'inside'
          : segment.kind === 'finish'
            ? 'finish'
            : segment.kind === 'verdict'
              ? 'verdict'
              : 'live';

    // On Verdict scene, render a HUGE smartphone-legible hero headline banner right above the dual cards!
    let adjustedTop = bodyTopY;
    let adjustedH = bodyH;
    if (panelMode === 'verdict' && timelineB) {
      const heroBannerH = Math.round(56 * scale);
      const bothOk = timelineA.summary.completedNormally && timelineB.summary.completedNormally;
      const faster =
        bothOk
          ? timelineA.totalDurationSec <= timelineB.totalDurationSec
            ? timelineA
            : timelineB
          : timelineA.summary.completedNormally
            ? timelineA
            : timelineB.summary.completedNormally
              ? timelineB
              : null;
      const slower = faster === timelineA ? timelineB : timelineA;
      const ratio =
        bothOk && faster && slower
          ? slower.totalDurationSec / Math.max(0.1, faster.totalDurationSec)
          : null;
      const deltaSec =
        bothOk && faster && slower ? Math.abs(slower.totalDurationSec - faster.totalDurationSec) : null;

      const bannerY = bodyTopY - Math.round(64 * scale);
      const heroText =
        ratio !== null && faster
          ? `${faster.macFamily.name.replace(/\s*\(.*?\)/g, '')}  ${ratio.toFixed(2)}× FASTER  (−${deltaSec!.toFixed(1)}s)`
          : faster
            ? `${faster.macFamily.name.replace(/\s*\(.*?\)/g, '')} ${isJa ? 'のみ完走（対抗機はOOM）' : 'COMPLETED · RIVAL OOM'}`
            : isJa
              ? '両機種ともメモリ不足 (OOM)'
              : 'BOTH CONFIGS OUT OF MEMORY';

      ctx.save();
      ctx.globalAlpha = easedEntry;
      ctx.fillStyle = faster ? 'rgba(6, 30, 24, 0.94)' : 'rgba(42, 10, 14, 0.94)';
      ctx.strokeStyle = faster ? '#10B981' : '#EF4444';
      ctx.lineWidth = Math.max(1.8, 2.2 * scale);
      roundRect(ctx, padX, bannerY, contentW, heroBannerH, Math.round(10 * scale));
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = faster ? '#34D399' : '#FCA5A5';
      ctx.font = `800 ${Math.round((isVertical ? 24 : 28) * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(heroText, padX + contentW / 2, bannerY + Math.round(37 * scale));
      ctx.textAlign = 'left';
      ctx.restore();
      adjustedTop = bodyTopY + Math.round(6 * scale);
      adjustedH = Math.max(180, safeBottomY - adjustedTop);
    }

    const gap = Math.round(22 * scale);
    if (machines.length === 2 && !isVertical && !isSquare) {
      const cw = (contentW - gap) / 2;
      drawMachinePanel(machines[0]!, padX, adjustedTop, cw, adjustedH, panelMode);
      drawMachinePanel(machines[1]!, padX + cw + gap, adjustedTop, cw, adjustedH, panelMode);
    } else if (machines.length === 2) {
      const ch = (adjustedH - gap) / 2;
      drawMachinePanel(machines[0]!, padX, adjustedTop, contentW, ch, panelMode);
      drawMachinePanel(machines[1]!, padX, adjustedTop + ch + gap, contentW, ch, panelMode);
    } else {
      drawMachinePanel(machines[0]!, padX, adjustedTop, contentW, adjustedH, panelMode);
    }
  }

  // 6. Event Callout Badge cleanly docked in the upper showcase gap (zero card collision!)
  if (segment.kind === 'live_exec' || segment.kind === 'finish') {
    const activeEvent = storyboard.extractedEvents.find(
      (ev) => videoSec >= ev.videoTimestampSec && videoSec <= ev.videoTimestampSec + 2.2,
    );
    if (activeEvent) {
      const evText = `${activeEvent.machineLabel}: ${isJa ? activeEvent.event.titleJa : activeEvent.event.title}`;
      ctx.font = `700 ${Math.round(15 * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const tw = ctx.measureText(evText).width + Math.round(28 * scale);
      const tx = padX + (contentW - tw) / 2;
      const ty = bodyTopY - Math.round(42 * scale);
      ctx.fillStyle =
        activeEvent.event.severity === 'error'
          ? 'rgba(220,38,38,0.95)'
          : activeEvent.event.severity === 'warning'
            ? 'rgba(217,119,6,0.95)'
            : 'rgba(14,165,233,0.95)';
      roundRect(ctx, tx, ty, tw, Math.round(30 * scale), Math.round(15 * scale));
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(evText, tx + Math.round(14 * scale), ty + Math.round(20 * scale));
    }
  }

  // 7. Permanent Scientific Honesty & Metadata Footer Bar
  const footY = H - footerH;
  ctx.fillStyle = isLight ? 'rgba(241,245,249,0.95)' : 'rgba(5,8,15,0.95)';
  ctx.fillRect(0, footY, W, footerH);
  ctx.fillStyle = cardBorder;
  ctx.fillRect(0, footY, W, 1);

  const modelSummary = timelineA.workloadResult.models
    .slice(0, 2)
    .map((m) => m.modelName)
    .join(' + ');
  const quantLabel = timelineA.workloadItems[0]?.params.quantization.toUpperCase() ?? '4-BIT';
  const simClockStr = `SIM ${simTimeSec.toFixed(1)}s / ${storyboard.simDurationSec.toFixed(1)}s (${storyboard.timeScaleFactor.toFixed(1)}×)`;

  const footFontPx = Math.round(13.5 * scale);
  ctx.fillStyle = fgMuted;
  ctx.font = `600 ${footFontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  drawWrappedText(
    ctx,
    `${modelSummary} (${quantLabel}) · ${timelineA.summary.confidence.toUpperCase()} · *Temp/Fan Conceptual · Data ${timelineA.dataVersion}`,
    padX,
    footY + Math.round(23 * scale),
    contentW,
    Math.round(19 * scale),
    2,
  );
  ctx.fillStyle = isLight ? '#0369A1' : '#38BDF8';
  ctx.fillText(
    `${simClockStr} · VIDEO ${videoSec.toFixed(1)}s / ${storyboard.durationSec.toFixed(0)}s`,
    padX,
    footY + Math.round((isVertical ? 72 : 46) * scale),
  );

  // Sleek progress rail along very bottom edge
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(
    0,
    H - Math.round(4 * scale),
    W * (videoSec / Math.max(0.1, storyboard.durationSec)),
    Math.round(4 * scale),
  );
}
