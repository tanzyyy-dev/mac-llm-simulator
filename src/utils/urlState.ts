import type { OperationalMode } from '@/schemas';
import type { AppMode, Currency, Locale, SystemMemorySettings, WorkloadItem } from '@/types';

export interface ShareableStatePayload {
  v: 1;
  appMode?: AppMode;
  opMode: OperationalMode;
  presetId?: string | null;
  mac?: {
    macFamilyId: string;
    socId: string;
    memoryGiB: number;
    storageGB: number;
  };
  items: Array<{
    m: string; // modelId
    q: string; // quantization
    b: string; // backend
    ctx?: number;
    inTok?: number;
    outTok?: number;
    bs?: number;
    kv?: string;
    keep?: boolean;
    iw?: number;
    ih?: number;
    st?: number;
    vw?: number;
    vh?: number;
    vd?: number;
    vf?: number;
    vs?: number;
    md?: number;
    ad?: number;
    ed?: number;
  }>;
  sys?: Partial<SystemMemorySettings>;
  cur?: Currency;
  lang?: Locale;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeShareableState(state: {
  appMode: AppMode;
  opMode: OperationalMode;
  activePresetId: string | null;
  selectedMac: { macFamilyId: string; socId: string; memoryGiB: number; storageGB: number } | null;
  items: WorkloadItem[];
  systemMemory: SystemMemorySettings;
  currency: Currency;
  locale: Locale;
}): string {
  const payload: ShareableStatePayload = {
    v: 1,
    appMode: state.appMode,
    opMode: state.opMode,
    presetId: state.activePresetId,
    mac: state.selectedMac ?? undefined,
    items: state.items
      .filter((i) => i.enabled)
      .map((i) => ({
        m: i.modelId,
        q: i.params.quantization,
        b: i.params.backend,
        ctx: i.params.contextLength,
        inTok: i.params.inputTokens,
        outTok: i.params.outputTokens,
        bs: i.params.batchSize,
        kv: i.params.kvCachePrecision,
        keep: i.keepLoadedAfterStep,
        iw: i.params.imageWidth,
        ih: i.params.imageHeight,
        st: i.params.inferenceSteps,
        vw: i.params.videoWidth,
        vh: i.params.videoHeight,
        vd: i.params.videoDurationSec,
        vf: i.params.videoFps,
        vs: i.params.videoSteps,
        md: i.params.musicDurationSec,
        ad: i.params.audioDurationSec,
        ed: i.params.embedDocCount,
      })),
    sys: state.systemMemory,
    cur: state.currency,
    lang: state.locale,
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeShareableState(encoded: string): ShareableStatePayload | null {
  try {
    const json = fromBase64Url(encoded);
    const parsed = JSON.parse(json) as Partial<ShareableStatePayload>;
    if (parsed.v !== 1 || !Array.isArray(parsed.items) || !parsed.opMode) {
      return null;
    }
    return parsed as ShareableStatePayload;
  } catch {
    return null;
  }
}
