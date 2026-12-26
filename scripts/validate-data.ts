import fs from 'node:fs';
import path from 'node:path';
import {
  BenchmarkCatalogSchema,
  CapabilityTagSchema,
  MacCatalogSchema,
  MetadataSchema,
  ModelCatalogSchema,
  PresetCatalogSchema,
  SocCatalogSchema,
} from '../src/schemas';

const DATA_DIR = path.resolve(process.cwd(), 'public/data');
const PII_PATH_RE = /\/Users\/|\/home\/|C:\\Users\\/i;

function readJson(filename: string): unknown {
  const fullPath = path.join(DATA_DIR, filename);
  const raw = fs.readFileSync(fullPath, 'utf-8');
  if (PII_PATH_RE.test(raw)) {
    throw new Error(`Personal/local filesystem path detected in public/data/${filename}`);
  }
  return JSON.parse(raw);
}

function main() {
  const errors: string[] = [];

  const metadata = MetadataSchema.parse(readJson('metadata.json'));
  const socCatalog = SocCatalogSchema.parse(readJson('socs.json'));
  const macCatalog = MacCatalogSchema.parse(readJson('macs.json'));
  const modelCatalog = ModelCatalogSchema.parse(readJson('models.json'));
  const benchmarkCatalog = BenchmarkCatalogSchema.parse(readJson('benchmarks.json'));
  const presetCatalog = PresetCatalogSchema.parse(readJson('presets.json'));

  const socIds = new Set(socCatalog.socs.map((s) => s.id));
  const socById = new Map(socCatalog.socs.map((s) => [s.id, s]));
  const modelIds = new Set(modelCatalog.models.map((m) => m.id));
  const modelById = new Map(modelCatalog.models.map((m) => [m.id, m]));

  // Referential & physical sanity checks for Macs and BTO options
  for (const mac of macCatalog.macs) {
    for (const bto of mac.btoOptions) {
      if (!socIds.has(bto.socId)) {
        errors.push(`Mac "${mac.id}" references unknown SoC "${bto.socId}"`);
        continue;
      }
      const soc = socById.get(bto.socId)!;
      if (!bto.allowedMemoryGiB.includes(bto.baseMemoryGiB)) {
        errors.push(`Mac "${mac.id}" (${bto.socId}): baseMemoryGiB ${bto.baseMemoryGiB} not in allowedMemoryGiB`);
      }
      if (!bto.allowedStorageGB.includes(bto.baseStorageGB)) {
        errors.push(`Mac "${mac.id}" (${bto.socId}): baseStorageGB ${bto.baseStorageGB} not in allowedStorageGB`);
      }
      for (const mem of bto.allowedMemoryGiB) {
        if (mem > soc.maxUnifiedMemoryGiB) {
          errors.push(`Mac "${mac.id}" (${bto.socId}): memory ${mem} GiB exceeds SoC max ${soc.maxUnifiedMemoryGiB} GiB`);
        }
        if (bto.memoryUpgradeUsd[String(mem)] === undefined) {
          errors.push(`Mac "${mac.id}" (${bto.socId}): missing memoryUpgradeUsd for ${mem} GiB`);
        }
        if (bto.memoryUpgradeJpy[String(mem)] === undefined) {
          errors.push(`Mac "${mac.id}" (${bto.socId}): missing memoryUpgradeJpy for ${mem} GiB`);
        }
      }
      for (const storage of bto.allowedStorageGB) {
        if (bto.storageUpgradeUsd[String(storage)] === undefined) {
          errors.push(`Mac "${mac.id}" (${bto.socId}): missing storageUpgradeUsd for ${storage} GB`);
        }
        if (bto.storageUpgradeJpy[String(storage)] === undefined) {
          errors.push(`Mac "${mac.id}" (${bto.socId}): missing storageUpgradeJpy for ${storage} GB`);
        }
      }
      if (mac.status === 'current' && (bto.basePriceUsd === null || bto.basePriceJpy === null)) {
        errors.push(`Current Mac "${mac.id}" (${bto.socId}) must specify basePriceUsd and basePriceJpy`);
      }
    }
  }

  // Benchmarks map for simulation-support cross-verification
  const perfMeasuredModelIds = new Set(
    benchmarkCatalog.benchmarks
      .filter(
        (b) =>
          b.provenance.confidence === 'measured' &&
          (b.metrics.decodeTokSec !== undefined ||
            b.metrics.prefillTokSec !== undefined ||
            b.metrics.generationSeconds !== undefined ||
            b.metrics.rtf !== undefined ||
            b.metrics.throughputTokSec !== undefined),
      )
      .map((b) => b.modelId),
  );

  // Model sanity & Phase 5 audit integrity checks
  const coveredCapabilityTags = new Set<string>();
  const seenIds = new Set<string>();
  for (const model of modelCatalog.models) {
    if (seenIds.has(model.id)) {
      errors.push(`Duplicate model id "${model.id}"`);
    }
    seenIds.add(model.id);

    if (model.activeParamsB > model.totalParamsB) {
      errors.push(`Model "${model.id}": activeParamsB (${model.activeParamsB}) > totalParamsB (${model.totalParamsB})`);
    }
    if (!model.isMoE && Math.abs(model.activeParamsB - model.totalParamsB) > 0.001) {
      errors.push(`Dense model "${model.id}" has activeParamsB != totalParamsB`);
    }
    if (!model.supportedQuantizations.includes(model.defaultQuantization)) {
      errors.push(`Model "${model.id}": defaultQuantization not in supportedQuantizations`);
    }
    if (!model.supportedBackends.includes(model.defaultBackend)) {
      errors.push(`Model "${model.id}": defaultBackend not in supportedBackends`);
    }
    if (!model.categories.includes(model.primaryCategory)) {
      errors.push(`Model "${model.id}": primaryCategory missing from categories`);
    }
    if (!model.modelFamily) {
      errors.push(`Model "${model.id}": missing required Phase 5 modelFamily`);
    }
    if (!model.capabilityTags || model.capabilityTags.length === 0) {
      errors.push(`Model "${model.id}": missing required Phase 5 capabilityTags`);
    } else {
      for (const tag of model.capabilityTags) coveredCapabilityTags.add(tag);
    }
    if (!model.compatibilityStatus) {
      errors.push(`Model "${model.id}": missing required Phase 5 compatibilityStatus`);
    }
    if (!model.simulationSupport) {
      errors.push(`Model "${model.id}": missing required Phase 5 simulationSupport`);
    }
    if (!model.priorityEvaluation) {
      errors.push(`Model "${model.id}": missing required Phase 5 priorityEvaluation`);
    }
    if (model.simulationSupport === 'full_measured' && !perfMeasuredModelIds.has(model.id)) {
      errors.push(
        `Model "${model.id}" claims simulationSupport="full_measured" without a measured throughput/time/RTF benchmark in benchmarks.json`,
      );
    }
    if (
      model.transformerConfig?.fullAttentionLayers !== undefined &&
      model.transformerConfig.fullAttentionLayers > model.transformerConfig.numHiddenLayers
    ) {
      errors.push(
        `Model "${model.id}": fullAttentionLayers (${model.transformerConfig.fullAttentionLayers}) > numHiddenLayers (${model.transformerConfig.numHiddenLayers})`,
      );
    }
    if (model.componentProfile?.loadingStrategy === 'staged_offload') {
      const diskMap = model.componentProfile.diskSizeGBByQuant ?? {};
      const resMap = model.componentProfile.residentPeakWeightsGiBByQuant ?? {};
      for (const [q, resGiB] of Object.entries(resMap)) {
        const diskGB = diskMap[q];
        if (diskGB !== undefined && resGiB > diskGB) {
          errors.push(
            `Model "${model.id}" (${q}): staged_offload residentPeakWeightsGiB (${resGiB}) exceeds diskSizeGB (${diskGB})`,
          );
        }
      }
    }
  }

  // Verify every Phase 5 capability tag is represented in the catalog
  for (const tag of CapabilityTagSchema.options) {
    if (!coveredCapabilityTags.has(tag)) {
      errors.push(`Phase 5 coverage gap: capabilityTag "${tag}" has zero registered models in models.json`);
    }
  }

  // Benchmark referential integrity
  for (const b of benchmarkCatalog.benchmarks) {
    if (!modelIds.has(b.modelId)) {
      errors.push(`Benchmark "${b.id}" references unknown model "${b.modelId}"`);
    }
    if (!socIds.has(b.socId)) {
      errors.push(`Benchmark "${b.id}" references unknown SoC "${b.socId}"`);
    }
  }

  // Preset referential integrity
  for (const p of presetCatalog.presets) {
    for (const item of p.items) {
      const model = modelById.get(item.modelId);
      if (!model) {
        errors.push(`Preset "${p.id}" references unknown model "${item.modelId}"`);
        continue;
      }
      if (item.quantization && !model.supportedQuantizations.includes(item.quantization)) {
        errors.push(`Preset "${p.id}" uses unsupported quant "${item.quantization}" for "${item.modelId}"`);
      }
      if (item.backend && !model.supportedBackends.includes(item.backend)) {
        errors.push(`Preset "${p.id}" uses unsupported backend "${item.backend}" for "${item.modelId}"`);
      }
    }
  }

  // Validate discovery staging artifact if present
  const stagingPath = path.join(DATA_DIR, 'discovery-candidates.json');
  if (fs.existsSync(stagingPath)) {
    const staging = readJson('discovery-candidates.json') as {
      policy?: string;
      candidates?: Array<{ repoId: string; reviewState: string }>;
    };
    if (staging.policy !== 'STAGING_ONLY_NEVER_AUTO_MERGE_TO_MODELS_JSON') {
      errors.push('discovery-candidates.json missing required STAGING_ONLY policy flag');
    }
    if (!Array.isArray(staging.candidates) || staging.candidates.length === 0) {
      errors.push('discovery-candidates.json must contain non-empty staged candidates array');
    }
  }

  if (errors.length > 0) {
    console.error('Data validation FAILED:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const distinctFamilies = new Set(modelCatalog.models.map((m) => m.modelFamily)).size;
  const totalQuantConfigs = modelCatalog.models.reduce((acc, m) => acc + m.supportedQuantizations.length, 0);

  console.log(
    `Data validation PASSED (updatedAt=${metadata.lastUpdatedAt}): ` +
      `${socCatalog.socs.length} SoCs, ${macCatalog.macs.length} Mac families, ` +
      `${modelCatalog.models.length} models (${distinctFamilies} families, ${totalQuantConfigs} quant configs, ${coveredCapabilityTags.size} capability tags), ` +
      `${benchmarkCatalog.benchmarks.length} benchmarks, ${presetCatalog.presets.length} presets.`,
  );
}

main();
