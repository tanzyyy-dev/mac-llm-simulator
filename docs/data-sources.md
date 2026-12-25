# Silicon Lab — Data Sources & Licensing Reference

Every hardware specification, model entry, and benchmark anchor in `public/data/*.json` includes provenance metadata (`sourceUrl`, `sourceName`, `retrievedAt`, `license`, `confidence`).

## Primary Data Sources

| Category | Source | URL | Scope |
| :--- | :--- | :--- | :--- |
| **Apple Silicon Hardware & Pricing** | Apple Official Technical Specifications & Store (US / Japan) | https://www.apple.com/mac/compare/ | SoC core bins, memory bandwidth (including M6 memory-dependent 153 vs 170 GB/s), official BTO memory/SSD constraints, exact US/JP store pricing |
| **macOS Metal Memory Limits** | Apple Developer Documentation (`MTLDevice.recommendedMaxWorkingSetSize`) | https://developer.apple.com/documentation/metal/mtldevice/recommendedmaxworkingsetsize | Default 66.7%–75% GPU wired working set ceilings & `iogpu.wired_limit_mb` semantics |
| **AI Model Architectures** | Hugging Face Model Cards & live `config.json` | https://huggingface.co/models | Total/active parameters, MoE/MLA geometry, layers, KV heads, head dimensions (e.g., Gemma 4 `head_dim=256`, native context lengths), licenses |
| **Primary-Source MLX Benchmarks** | Apple Machine Learning Research — *Exploring LLMs with MLX and the Neural Accelerators in the M5 GPU* | https://machinelearning.apple.com/research/exploring-llms-mlx-m5 | Verbatim Table 1 time-to-first-token (TTFT) & 4-bit MLX decode speed anchors on Apple M5; M5/M6 Neural Accelerator prefill calibration (3.4–3.6×) |
| **llama.cpp Benchmarks (Reference Calibration)** | `ggml-org/llama.cpp` Apple Silicon Discussion #4167 | https://github.com/ggml-org/llama.cpp/discussions/4167 | Community Metal `pp512` & `tg128` bandwidth-efficiency calibration for analytical Roofline estimation |
| **MLX / VLM / Audio / Diffusion Runtimes** | `ml-explore/mlx-lm`, `Blaizzy/mlx-vlm`, `Blaizzy/mlx-audio`, `filipstrand/mflux` | https://github.com/ml-explore/mlx-lm | Verified Apple Silicon backend compatibility, memory overhead profiles, and quantization support |

See [docs/data-audit-report.md](./data-audit-report.md) for the complete primary-source verification audit log.

## Updating Datasets

- **Automated Weekly Verification**: `.github/workflows/data-refresh.yml` executes `pnpm run refresh:hf` (non-destructive Hugging Face public API check), runs `pnpm run validate:data` and `pnpm run test`, and opens a review PR only if all checks pass.
- **Manual Hardware / Price Updates**: Apple Store BTO pricing and new Mac releases must be verified manually against official `apple.com` and `apple.com/jp` pages and committed via PR after passing `pnpm run validate:data`.
