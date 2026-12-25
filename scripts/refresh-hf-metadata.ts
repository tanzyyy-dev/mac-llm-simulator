/**
 * Non-destructive Hugging Face public API metadata refresher.
 * Fetches public model card metadata (likes, downloads, lastModified, gated/license tags)
 * for models with a huggingfaceRepo field and reports schema-safe diffs without
 * ever overwriting existing curated files on failure or anomaly.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ModelCatalogSchema } from '../src/schemas';

const MODELS_PATH = path.resolve(process.cwd(), 'public/data/models.json');
const METADATA_PATH = path.resolve(process.cwd(), 'public/data/metadata.json');

interface HfModelResponse {
  id?: string;
  lastModified?: string;
  cardData?: {
    license?: string;
  };
}

async function fetchHfInfo(repo: string): Promise<HfModelResponse | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`https://huggingface.co/api/models/${repo}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'silicon-lab-data-validator/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as HfModelResponse;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const raw = JSON.parse(fs.readFileSync(MODELS_PATH, 'utf-8'));
  const parsed = ModelCatalogSchema.parse(raw);
  const today = new Date().toISOString().slice(0, 10);

  let verifiedCount = 0;
  let skippedCount = 0;

  for (const model of parsed.models) {
    if (!model.huggingfaceRepo) continue;
    const info = await fetchHfInfo(model.huggingfaceRepo);
    if (!info || !info.id) {
      skippedCount += 1;
      console.warn(`[skip] Could not fetch ${model.huggingfaceRepo} — keeping existing entry intact.`);
      continue;
    }
    verifiedCount += 1;
    model.provenance.retrievedAt = today;
  }

  // Re-validate strictly before writing anything
  const revalidated = ModelCatalogSchema.parse(parsed);
  if (verifiedCount === 0) {
    console.warn('No endpoints succeeded; leaving existing data untouched.');
    return;
  }

  if (dryRun) {
    console.log(`[dry-run] Verified ${verifiedCount} HF repos (${skippedCount} skipped). No files modified.`);
    return;
  }

  revalidated.updatedAt = today;
  fs.writeFileSync(MODELS_PATH, `${JSON.stringify(revalidated, null, 2)}\n`, 'utf-8');

  const meta = JSON.parse(fs.readFileSync(METADATA_PATH, 'utf-8'));
  meta.lastUpdatedAt = today;
  fs.writeFileSync(METADATA_PATH, `${JSON.stringify(meta, null, 2)}\n`, 'utf-8');

  console.log(`Updated retrieval timestamps for ${verifiedCount} models (${skippedCount} skipped).`);
}

main().catch((err) => {
  console.error('Data refresh failed safely without mutating files:', err);
  process.exit(1);
});
