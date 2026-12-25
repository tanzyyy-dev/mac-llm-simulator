# Silicon Lab — Data Sources & Licensing Reference

Every hardware specification, model entry, and benchmark anchor in `public/data/*.json` includes provenance metadata (`sourceUrl`, `sourceName`, `retrievedAt`, `license`, `confidence`).

## Primary Data Sources

| Category | Source | URL | Scope |
| :--- | :--- | :--- | :--- |
| **Apple Silicon Hardware & Pricing** | Apple Official Technical Specifications & Store (US / Japan) | https://www.apple.com/mac/compare/ | SoC core bins, memory bandwidth, official BTO memory/SSD constraints, US/JP base prices |
| **macOS Metal Memory Limits** | Apple Developer Documentation (`MTLDevice.recommendedMaxWorkingSetSize`) | https://developer.apple.com/documentation/metal/mtldevice/recommendedmaxworkingsetsize | Default 66.7%–75% GPU wired working set ceilings & `iogpu.wired_limit_mb` semantics |
| **AI Model Architectures** | Hugging Face Model Cards & `config.json` | https://huggingface.co/models | Total/active parameters, MoE/MLA geometry, layers, KV heads, head dimensions, licenses |
| **llama.cpp Benchmarks** | `ggml-org/llama.cpp` Apple Silicon Discussion #4167 | https://github.com/ggml-org/llama.cpp/discussions/4167 | Metal `pp512` & `tg128` measurements on Apple Silicon |
| **MLX / VLM / Audio / Diffusion Benchmarks** | `ml-explore/mlx-lm`, `Blaizzy/mlx-vlm`, `Blaizzy/mlx-audio`, `filipstrand/mflux` | https://github.com/ml-explore/mlx-lm | Native MLX throughput, memory footprints, and quantization behavior |

## Updating Datasets

- **Automated Weekly Verification**: `.github/workflows/data-refresh.yml` executes `pnpm run refresh:hf` (non-destructive Hugging Face public API check), runs `pnpm run validate:data` and `pnpm run test`, and opens a review PR only if all checks pass.
- **Manual Hardware / Price Updates**: Apple Store BTO pricing and new Mac releases must be verified manually against official `apple.com` and `apple.com/jp` pages and committed via PR after passing `pnpm run validate:data`.
