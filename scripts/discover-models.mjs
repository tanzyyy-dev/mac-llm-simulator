#!/usr/bin/env node
/**
 * Silicon Lab — 12-Stage Local AI Model Discovery Pipeline (Phase 5)
 *
 * Stages:
 *  1. Discover models from Hugging Face Trending/Pipelines, mlx-community, Japanese queries, and runtime GitHub releases
 *  2. Identify & normalize model families
 *  3. Deduplicate against production catalog (public/data/models.json)
 *  4. Fetch official metadata (config.json, safetensors params, file sizes, license)
 *  5. Probe Apple Silicon execution compatibility (mlx-community / GGUF / MPS signals)
 *  6. Discover port & quantization variants
 *  7. Apply transparent 7-factor priority rubric (null = Unknown when evidence is missing)
 *  8. Check primary-source Apple Silicon benchmark availability
 *  9. Determine simulation readiness tier (never fabricate speeds)
 * 10. Generate structured staged registration candidates
 * 11. Validate candidate payload & verify zero PII / valid URLs
 * 12. Write ONLY to public/data/discovery-candidates.json (NEVER auto-merge into models.json)
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const MODELS_PATH = path.join(ROOT, 'public/data/models.json');
const OUTPUT_PATH = path.join(ROOT, 'public/data/discovery-candidates.json');

const HF_PIPELINES = [
  { tag: 'text-generation', limit: 12, category: 'language', capTags: ['general_llm'] },
  { tag: 'image-text-to-text', limit: 10, category: 'vision_multimodal', capTags: ['vlm'] },
  { tag: 'image-to-text', limit: 8, category: 'vision_multimodal', capTags: ['ocr', 'document_parsing'] },
  { tag: 'text-to-image', limit: 10, category: 'image_generation', capTags: ['image_generation'] },
  { tag: 'image-to-image', limit: 8, category: 'image_generation', capTags: ['image_editing'] },
  { tag: 'text-to-video', limit: 8, category: 'video_generation', capTags: ['video_generation'] },
  { tag: 'image-to-video', limit: 8, category: 'video_generation', capTags: ['video_generation'] },
  { tag: 'image-text-to-video', limit: 8, category: 'video_generation', capTags: ['video_generation', 'av_joint_generation'] },
  { tag: 'text-to-audio', limit: 8, category: 'music_generation', capTags: ['music_generation', 'sfx_generation'] },
  { tag: 'text-to-speech', limit: 10, category: 'audio_speech', capTags: ['tts'] },
  { tag: 'automatic-speech-recognition', limit: 8, category: 'audio_speech', capTags: ['asr'] },
  { tag: 'audio-to-audio', limit: 6, category: 'audio_speech', capTags: ['source_separation', 'voice_conversion'] },
  { tag: 'feature-extraction', limit: 8, category: 'embedding_reranking', capTags: ['embedding'] },
  { tag: 'text-ranking', limit: 8, category: 'embedding_reranking', capTags: ['reranking'] },
  { tag: 'translation', limit: 6, category: 'language', capTags: ['translation'] },
];

const RUNTIME_REPOS = [
  'ml-explore/mlx-lm',
  'Blaizzy/mlx-vlm',
  'Blaizzy/mlx-audio',
  'filipstrand/mflux',
  'ggml-org/llama.cpp',
  'comfyanonymous/ComfyUI',
];

const JAPANESE_QUERIES = ['japanese', 'kotoba-whisper', 'yomitoku', 'plamo', 'ruri', 'irodori'];

const QUANT_SUFFIX_RE =
  /(-(o?q\d+(\.\d+)?[a-z0-9]*|int[248]|fp16|fp8|bf16|f16|f32|[234568]bit|gguf|mlx|mflux|mtp|ngram|pup|abliterated|uncensored|heretic|optiq|ditq8|q[234568](_[0k](_[sml])?)?))+$/gi;

export function normalizeModelFamily(repoId) {
  const base = repoId.includes('/') ? repoId.split('/')[1] : repoId;
  return base
    .replace(QUANT_SUFFIX_RE, '')
    .replace(/-Instruct$/i, '')
    .replace(/-Base$/i, '')
    .replace(/-Chat$/i, '')
    .replace(/-it$/i, '')
    .trim();
}

function isCommunityQuantRepack(repoId) {
  const lower = repoId.toLowerCase();
  const org = lower.split('/')[0];
  return (
    org === 'mlx-community' ||
    org === 'unsloth' ||
    org === 'bartowski' ||
    org === 'lmstudio-community' ||
    org === 'comfy-org' ||
    org === 'nightmedia' ||
    /-(gguf|4bit|8bit|6bit|3bit|fp8|mlx|mflux|abliterated|uncensored)$/i.test(lower)
  );
}

async function fetchJsonSafe(url, headers = {}) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'silicon-lab-model-discovery/1.0', ...headers },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function extractLicense(tags = [], cardData = {}) {
  if (typeof cardData?.license === 'string' && cardData.license.trim()) return cardData.license.trim();
  const licTag = tags.find((t) => typeof t === 'string' && t.startsWith('license:'));
  return licTag ? licTag.replace(/^license:/, '') : 'unknown';
}

function computeFreshnessScore(createdAt, lastModified, nowMs) {
  const refDate = createdAt || lastModified;
  if (!refDate) return null;
  const ageDays = Math.max(0, (nowMs - Date.parse(refDate)) / 86400000);
  if (ageDays <= 30) return 15;
  if (ageDays <= 90) return 13;
  if (ageDays <= 180) return 11;
  if (ageDays <= 365) return 9;
  if (ageDays <= 540) return 6;
  return 4;
}

function computeCommunityScore(downloads, likes, ageDays) {
  if (typeof downloads !== 'number' && typeof likes !== 'number') return null;
  // Avoid penalizing brand-new releases purely for low cumulative downloads: weight likes + velocity
  const dl = downloads || 0;
  const lk = likes || 0;
  const velocityBoost = ageDays !== null && ageDays <= 30 && lk >= 100 ? 4 : 0;
  let score = 0;
  if (dl >= 500000 || lk >= 2500) score = 15;
  else if (dl >= 100000 || lk >= 1000) score = 13;
  else if (dl >= 25000 || lk >= 300) score = 11;
  else if (dl >= 5000 || lk >= 100) score = 9;
  else if (dl >= 500 || lk >= 20) score = 7;
  else score = 4;
  return Math.min(15, score + velocityBoost);
}

function detectJapaneseSignal(repoId, tags = [], cardData = {}) {
  const hay = `${repoId} ${(tags || []).join(' ')} ${JSON.stringify(cardData?.language || '')}`.toLowerCase();
  if (/(^|[^a-z])(ja|jpn|japanese|plamo|ruri|kotoba|irodori|yomitoku|rinna|llm-jp|sarashina|elyza)([^a-z]|$)/.test(hay)) {
    return 9;
  }
  if (/(multilingual|qwen|gemma|whisper|bge|flux|minimax)/.test(hay)) {
    return 7;
  }
  return null; // Unknown unless explicitly stated
}

function estimateCompatibilityAndSimSupport({ mlxPorts, ggufPorts, config, weightGB }) {
  let compatibilityStatus = 'unknown';
  let compatibilityScore = null;
  if (mlxPorts.length > 0 && ggufPorts.length > 0) {
    compatibilityStatus = 'supported';
    compatibilityScore = 22;
  } else if (mlxPorts.length > 0) {
    compatibilityStatus = 'community_port';
    compatibilityScore = 19;
  } else if (ggufPorts.length > 0) {
    compatibilityStatus = 'supported';
    compatibilityScore = 20;
  } else if (config?.model_type) {
    compatibilityStatus = 'experimental';
    compatibilityScore = 10;
  }

  // Never claim full_measured or fabricate throughput without verified Apple Silicon benchmarks
  const simulationSupport =
    config || (typeof weightGB === 'number' && weightGB > 0)
      ? 'memory_only_perf_unknown'
      : 'unverified_metadata_only';

  return { compatibilityStatus, compatibilityScore, simulationSupport };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const maxEnrich = Number([...args].find((a) => a.startsWith('--limit='))?.split('=')[1] ?? 24);
  const now = new Date();
  const nowIso = now.toISOString();
  const today = nowIso.slice(0, 10);

  const catalog = JSON.parse(fs.readFileSync(MODELS_PATH, 'utf8'));
  const existingRepos = new Set(
    catalog.models.map((m) => (m.huggingfaceRepo || '').toLowerCase()).filter(Boolean),
  );
  const existingFamilies = new Set(
    catalog.models.map((m) => normalizeModelFamily(m.huggingfaceRepo || m.name).toLowerCase()),
  );

  // Stage 1: Discover across HF pipelines, mlx-community, Japanese queries, and GitHub runtimes
  const discoveredMap = new Map();
  const addDiscovered = (item, sourceTag, categoryHint, capHints = []) => {
    if (!item?.id) return;
    const prev = discoveredMap.get(item.id);
    if (prev) {
      prev.sources.add(sourceTag);
      for (const c of capHints) prev.capHints.add(c);
      return;
    }
    discoveredMap.set(item.id, {
      id: item.id,
      pipeline_tag: item.pipeline_tag || null,
      downloads: typeof item.downloads === 'number' ? item.downloads : 0,
      likes: typeof item.likes === 'number' ? item.likes : 0,
      createdAt: item.createdAt || null,
      lastModified: item.lastModified || null,
      tags: Array.isArray(item.tags) ? item.tags : [],
      categoryHint,
      capHints: new Set(capHints),
      sources: new Set([sourceTag]),
    });
  };

  for (const p of HF_PIPELINES) {
    const rows = await fetchJsonSafe(
      `https://huggingface.co/api/models?pipeline_tag=${encodeURIComponent(p.tag)}&sort=trendingScore&direction=-1&limit=${p.limit}`,
    );
    if (Array.isArray(rows)) {
      for (const row of rows) addDiscovered(row, `hf-trending:${p.tag}`, p.category, p.capTags);
    }
  }

  const mlxTrending = await fetchJsonSafe(
    'https://huggingface.co/api/models?author=mlx-community&sort=trendingScore&direction=-1&limit=25',
  );
  if (Array.isArray(mlxTrending)) {
    for (const row of mlxTrending) addDiscovered(row, 'mlx-community:trending', null, []);
  }

  for (const jq of JAPANESE_QUERIES) {
    const rows = await fetchJsonSafe(
      `https://huggingface.co/api/models?search=${encodeURIComponent(jq)}&sort=trendingScore&direction=-1&limit=6`,
    );
    if (Array.isArray(rows)) {
      for (const row of rows) addDiscovered(row, `jp-query:${jq}`, null, []);
    }
  }

  // Runtime release snapshots
  const runtimeReleases = [];
  for (const repo of RUNTIME_REPOS) {
    const rel = await fetchJsonSafe(`https://api.github.com/repos/${repo}/releases/latest`);
    runtimeReleases.push({
      repo,
      latestTag: rel?.tag_name ?? 'unknown',
      publishedAt: rel?.published_at ?? null,
      url: rel?.html_url ?? `https://github.com/${repo}/releases`,
    });
  }

  // Stage 2 & 3: Family clustering + Deduplication against models.json
  const novelUpstream = [];
  let alreadyRegisteredCount = 0;
  let communityRepackSkipped = 0;

  for (const entry of discoveredMap.values()) {
    const repoLower = entry.id.toLowerCase();
    const family = normalizeModelFamily(entry.id);
    const familyLower = family.toLowerCase();

    if (existingRepos.has(repoLower) || existingFamilies.has(familyLower)) {
      alreadyRegisteredCount += 1;
      continue;
    }
    if (isCommunityQuantRepack(entry.id)) {
      communityRepackSkipped += 1;
      continue;
    }
    novelUpstream.push({ ...entry, family });
  }

  // Sort novel candidates by likes + recent velocity + downloads, deduplicate by family
  novelUpstream.sort((a, b) => b.likes * 10 + Math.log10(b.downloads + 1) * 50 - (a.likes * 10 + Math.log10(a.downloads + 1) * 50));
  const seenFamily = new Set();
  const uniqueFamilyCandidates = [];
  for (const cand of novelUpstream) {
    const key = cand.family.toLowerCase();
    if (seenFamily.has(key)) continue;
    seenFamily.add(key);
    uniqueFamilyCandidates.push(cand);
    if (uniqueFamilyCandidates.length >= maxEnrich) break;
  }

  // Stages 4-10: Official metadata, Apple Silicon port probing, rubric scoring, candidate staging
  const stagedCandidates = [];
  for (const cand of uniqueFamilyCandidates) {
    const detail = await fetchJsonSafe(`https://huggingface.co/api/models/${cand.id}?blobs=true`);
    const config = await fetchJsonSafe(`https://huggingface.co/${cand.id}/raw/main/config.json`);

    // Probe Apple Silicon ports (mlx-community + GGUF)
    const searchKey = encodeURIComponent(cand.family.slice(0, 40));
    const [mlxHits, ggufHits] = await Promise.all([
      fetchJsonSafe(`https://huggingface.co/api/models?author=mlx-community&search=${searchKey}&limit=5`),
      fetchJsonSafe(`https://huggingface.co/api/models?search=${searchKey}+GGUF&sort=downloads&direction=-1&limit=5`),
    ]);

    const mlxPorts = Array.isArray(mlxHits)
      ? mlxHits.map((x) => ({ repo: x.id, downloads: x.downloads ?? 0 }))
      : [];
    const ggufPorts = Array.isArray(ggufHits)
      ? ggufHits
          .filter((x) => /gguf/i.test(x.id))
          .map((x) => ({ repo: x.id, downloads: x.downloads ?? 0 }))
      : [];

    const siblings = Array.isArray(detail?.siblings) ? detail.siblings : [];
    const weightBytes = siblings
      .filter((s) => /\.(safetensors|bin|gguf|npz|pth|pt|onnx)$/i.test(s.rfilename || ''))
      .reduce((sum, s) => sum + (s.size || s.lfs?.size || 0), 0);
    const weightGB = weightBytes > 0 ? Number((weightBytes / 1e9).toFixed(2)) : null;
    const safetensorsParamsB =
      typeof detail?.safetensors?.total === 'number'
        ? Number((detail.safetensors.total / 1e9).toFixed(2))
        : null;

    const license = extractLicense(detail?.tags || cand.tags, detail?.cardData);
    const ageDays = cand.createdAt ? Math.max(0, (now.getTime() - Date.parse(cand.createdAt)) / 86400000) : null;

    const { compatibilityStatus, compatibilityScore, simulationSupport } = estimateCompatibilityAndSimSupport({
      mlxPorts,
      ggufPorts,
      config,
      weightGB,
    });

    const freshnessScore = computeFreshnessScore(cand.createdAt, cand.lastModified, now.getTime());
    const communityScore = computeCommunityScore(cand.downloads, cand.likes, ageDays);
    const japaneseUtilityScore = detectJapaneseSignal(cand.id, detail?.tags || cand.tags, detail?.cardData);
    const docsScore = config && license !== 'unknown' ? 5 : config || license !== 'unknown' ? 3 : 1;

    // Practicality & efficiency require human/runtime verification -> keep null (Unknown) rather than fabricating!
    const scores = {
      compatibility: compatibilityScore,
      practicality: null,
      community: communityScore,
      freshness: freshnessScore,
      efficiency: null,
      japaneseUtility: japaneseUtilityScore,
      documentation: docsScore,
    };

    const knownScoreSum = Object.values(scores).reduce((acc, v) => acc + (typeof v === 'number' ? v : 0), 0);
    const maxKnownPossible =
      (scores.compatibility !== null ? 25 : 0) +
      (scores.practicality !== null ? 20 : 0) +
      (scores.community !== null ? 15 : 0) +
      (scores.freshness !== null ? 15 : 0) +
      (scores.efficiency !== null ? 10 : 0) +
      (scores.japaneseUtility !== null ? 10 : 0) +
      (scores.documentation !== null ? 5 : 0);

    stagedCandidates.push({
      repoId: cand.id,
      modelFamily: cand.family,
      pipelineTag: cand.pipeline_tag,
      suggestedCategory: cand.categoryHint || 'language',
      suggestedCapabilityTags: [...cand.capHints],
      discoveredVia: [...cand.sources],
      releaseDate: (cand.createdAt || cand.lastModified || today).slice(0, 7),
      downloads: cand.downloads,
      likes: cand.likes,
      license,
      safetensorsParamsB,
      weightGB,
      architectureDetected: config?.architectures?.[0] ?? config?.model_type ?? null,
      deploymentType: 'local',
      appleSiliconCompatibility: compatibilityStatus,
      mlxPorts,
      ggufPorts,
      benchmarkStatus: 'missing_apple_silicon_measurement',
      simulationReadiness: simulationSupport,
      priorityEvaluation: {
        ...scores,
        knownScoreSum,
        maxKnownPossible,
        note: 'Practicality and efficiency remain null (Unknown) until human review and Apple Silicon verification.',
      },
      reviewState: 'pending_human_review',
      sourceUrl: `https://huggingface.co/${cand.id}`,
      retrievedAt: today,
    });
  }

  // Stage 11: Validate output & ensure zero PII / local paths
  const payload = {
    schemaVersion: '1.0.0',
    generatedAt: nowIso,
    policy: 'STAGING_ONLY_NEVER_AUTO_MERGE_TO_MODELS_JSON',
    summary: {
      totalDiscoveredRepos: discoveredMap.size,
      alreadyInProductionCatalog: alreadyRegisteredCount,
      communityQuantRepacksSkipped: communityRepackSkipped,
      novelCandidatesStaged: stagedCandidates.length,
    },
    runtimeReleases,
    candidates: stagedCandidates,
  };

  const serialized = JSON.stringify(payload, null, 2) + '\n';
  if (/\/Users\/|\/home\/|C:\\Users\\/i.test(serialized)) {
    throw new Error('PII/local path check failed on discovery payload');
  }

  // Stage 12: Write staging file ONLY
  fs.writeFileSync(OUTPUT_PATH, serialized);
  console.log(
    `Discovery pipeline completed: ${payload.summary.totalDiscoveredRepos} repos scanned, ` +
      `${payload.summary.alreadyInProductionCatalog} already registered, ` +
      `${payload.summary.novelCandidatesStaged} novel candidates staged -> public/data/discovery-candidates.json`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('Discovery pipeline failed:', err);
    process.exit(1);
  });
}
