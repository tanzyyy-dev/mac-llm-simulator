# Extending Silicon Lab Data (Models, Macs & Benchmarks)

All domain datasets live in `public/data/` and are strictly validated by Zod schemas in `src/schemas/` via `pnpm run validate:data`.

## 1. Adding a New AI Model (`public/data/models.json`)

1. Inspect the model's Hugging Face `config.json` and model card to verify:
   - Exact `totalParamsB` and `activeParamsB` (for MoE models, `isMoE: true` and `activeParamsB < totalParamsB`).
   - Transformer geometry (`numHiddenLayers`, `hiddenSize`, `numAttentionHeads`, `numKeyValueHeads`, `headDim`, `maxContextLength`, plus `isMLA`, `kvLoraRank`, `qkRopeHeadDim` if MLA).
   - Official license string and public `sourceUrl`.
   - Honest `appleSiliconStatus` (`verified` | `partial` | `unverified` | `unsupported`).
2. Append the entry to `public/data/models.json`.
3. Run `pnpm run validate:data && pnpm run test`.

## 2. Adding a New Mac or BTO Option (`public/data/socs.json` & `public/data/macs.json`)

1. If introducing a new Apple Silicon SoC, add it to `public/data/socs.json` with official `memoryBandwidthGBs`, CPU/GPU core counts, `hasGpuNeuralAccelerators`, and `provenance`.
2. Add the Mac family or new `btoOptions` block to `public/data/macs.json`:
   - Enforce exact Apple BTO pairings in `allowedMemoryGiB` and `allowedStorageGB`.
   - Set `status: "current"` for active Apple Store configurations (with `basePriceUsd` and `basePriceJpy`), or `status: "discontinued"` (with `null` prices if official pricing is unavailable) for legacy owned Macs.
3. Run `pnpm run validate:data` — the validator rejects any memory capacity exceeding `soc.maxUnifiedMemoryGiB`, missing upgrade price entries, or invalid base tiers.

## 3. Adding a Measured Benchmark (`public/data/benchmarks.json`)

1. Record the exact `modelId`, `socId`, `backend`, `quantization`, test parameters (`contextLength` / `resolution` / `steps`), and measured metrics (`decodeTokSec`, `prefillTokSec`, `generationSeconds`, or `rtf`).
2. Populate `provenance` with `confidence: "measured"`, `measuredAt`, `methodology`, and a verifiable `sourceUrl`.
3. Run `pnpm run validate:data && pnpm run test`. The performance engine automatically prioritizes exact matches (`measured`) and interpolates nearby SoCs/quants (`interpolated`) from the new anchor!
