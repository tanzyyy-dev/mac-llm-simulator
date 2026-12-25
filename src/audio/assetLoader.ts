/**
 * On-demand static audio asset loader for Silicon Lab.
 * Uses `import.meta.env.BASE_URL` so assets resolve seamlessly on both root
 * and GitHub Pages subpath deployments (e.g. /mac-llm-simulator/).
 * Caches raw ArrayBuffers in memory so live AudioContext and Video Studio
 * OfflineAudioContext share zero-duplicate fetches.
 */

export type BgmTrackId =
  | 'hardware_race'
  | 'cinematic_technology'
  | 'scientific_ambient'
  | 'minimal_electronic'
  | 'none';

export type SfxId =
  | 'ui_tap'
  | 'sim_start'
  | 'model_loaded'
  | 'tool_tick'
  | 'pressure_warn'
  | 'oom_alert'
  | 'task_complete'
  | 'cine_reveal'
  | 'cine_whoosh'
  | 'cine_verdict';

export type FanLoopId = 'fan_low_loop' | 'fan_high_loop';

export type NarrationCueId =
  | 'intro'
  | 'start'
  | 'loaded'
  | 'pressure'
  | 'thermal'
  | 'finish'
  | 'disclaimer';

const rawBufferCache = new Map<string, Promise<ArrayBuffer | null>>();
const decodedByContext = new WeakMap<BaseAudioContext, Map<string, Promise<AudioBuffer | null>>>();

function getAssetBaseUrl(): string {
  const base =
    (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
  return base.endsWith('/') ? base : `${base}/`;
}

export function resolveAudioAssetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  return `${getAssetBaseUrl()}assets/audio/${clean}`;
}

export function getBgmAssetPath(track: Exclude<BgmTrackId, 'none'>): string {
  return `bgm/${track}.mp3`;
}

export function getSfxAssetPath(id: SfxId): string {
  return `sfx/${id}.mp3`;
}

export function getFanLoopAssetPath(id: FanLoopId): string {
  return `fan/${id}.mp3`;
}

export function getNarrationAssetPath(locale: 'ja' | 'en', id: NarrationCueId): string | null {
  // Neural narration assets are generated in Japanese via Irodori-TTS v5 (MIT).
  // English mode relies cleanly on captions without artificial robotic speech.
  if (locale !== 'ja') return null;
  return `narration/ja/${id}.mp3`;
}

async function fetchRawAudio(relativePath: string): Promise<ArrayBuffer | null> {
  if (typeof fetch === 'undefined') return null;
  const cached = rawBufferCache.get(relativePath);
  if (cached) return cached;

  const promise = (async () => {
    try {
      const res = await fetch(resolveAudioAssetUrl(relativePath));
      if (!res.ok) return null;
      return await res.arrayBuffer();
    } catch {
      return null;
    }
  })();

  rawBufferCache.set(relativePath, promise);
  return promise;
}

/**
 * Decodes an audio asset into the supplied AudioContext or OfflineAudioContext.
 * Returns null gracefully when unavailable (e.g. headless unit test / offline cache miss),
 * allowing the Audio Engine to fall back seamlessly to procedural Web Audio synthesis.
 */
export async function loadDecodedAudio(
  ctx: BaseAudioContext,
  relativePath: string | null,
): Promise<AudioBuffer | null> {
  if (!relativePath) return null;
  let ctxCache = decodedByContext.get(ctx);
  if (!ctxCache) {
    ctxCache = new Map();
    decodedByContext.set(ctx, ctxCache);
  }
  const existing = ctxCache.get(relativePath);
  if (existing) return existing;

  const task = (async () => {
    const raw = await fetchRawAudio(relativePath);
    if (!raw || raw.byteLength < 64) return null;
    try {
      // slice(0) guarantees a fresh non-detached ArrayBuffer copy for decodeAudioData
      return await ctx.decodeAudioData(raw.slice(0));
    } catch {
      return null;
    }
  })();

  ctxCache.set(relativePath, task);
  return task;
}

export interface BgmTrackMetadata {
  id: BgmTrackId;
  label: string;
  labelJa: string;
  bpm: number | null;
  mood: string;
  moodJa: string;
}

export const BGM_TRACKS: BgmTrackMetadata[] = [
  {
    id: 'hardware_race',
    label: 'Hardware Race (124 BPM)',
    labelJa: 'Hardware Race（疾走エレクトロ・124 BPM）',
    bpm: 124,
    mood: 'Rhythmic benchmark pulse with clean vocal space',
    moodJa: '対決映像向けの軽快なパルス＆リズミカルビート',
  },
  {
    id: 'cinematic_technology',
    label: 'Cinematic Technology (108 BPM)',
    labelJa: 'Cinematic Technology（先進テック・108 BPM）',
    bpm: 108,
    mood: 'Warm analog synth & felt piano build-up',
    moodJa: '洗練された電子音と控えめな低音のプロダクト演出曲',
  },
  {
    id: 'scientific_ambient',
    label: 'Scientific Ambient (84 BPM)',
    labelJa: 'Scientific Ambient（研究室アンビエント・84 BPM）',
    bpm: 84,
    mood: 'Calm technical laboratory atmosphere',
    moodJa: '熱・メモリ解説に馴染む落ち着いたアンビエント',
  },
  {
    id: 'minimal_electronic',
    label: 'Minimal Electronic (118 BPM)',
    labelJa: 'Minimal Electronic（ショート動画向け・118 BPM）',
    bpm: 118,
    mood: 'Crisp agile beat for 15–30s social videos',
    moodJa: 'SNS・縦型ショート動画向けの軽快ミニマル',
  },
  {
    id: 'none',
    label: 'No Music (SFX & Fan Only)',
    labelJa: 'BGMなし（効果音・ファン音のみ）',
    bpm: null,
    mood: 'Pure hardware acoustics & event cues',
    moodJa: '冷却ファン音とイベント効果音のみで構成',
  },
];
