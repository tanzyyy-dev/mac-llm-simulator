import fs from 'node:fs';
import path from 'node:path';
import {
  BenchmarkCatalogSchema,
  MacCatalogSchema,
  MetadataSchema,
  ModelCatalogSchema,
  PresetCatalogSchema,
  SocCatalogSchema,
} from '../src/schemas';

const DATA_DIR = path.resolve(process.cwd(), 'public/data');

function readJson(filename: string): unknown {
  const fullPath = path.join(DATA_DIR, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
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

  // Model sanity checks
  for (const model of modelCatalog.models) {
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

  if (errors.length > 0) {
    console.error('Data validation FAILED:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Data validation PASSED (updatedAt=${metadata.lastUpdatedAt}): ` +
      `${socCatalog.socs.length} SoCs, ${macCatalog.macs.length} Mac families, ` +
      `${modelCatalog.models.length} models, ${benchmarkCatalog.benchmarks.length} benchmarks, ` +
      `${presetCatalog.presets.length} presets.`,
  );
}

main();
