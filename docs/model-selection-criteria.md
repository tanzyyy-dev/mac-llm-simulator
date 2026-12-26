# Silicon Lab — AI Model Selection Criteria & Governance (Phase 5)

**Effective Date**: `2026-12-26`  
**Scope**: All AI models registered in [`public/data/models.json`](../public/data/models.json) and staged in [`public/data/discovery-candidates.json`](../public/data/discovery-candidates.json).

---

## 1. Fundamental Principles

1. **Zero Reliance on Pretrained Memory**: Every model specification, parameter count, architecture geometry (`config.json`), weight footprint, license, and Apple Silicon runtime port must be verified from live primary sources (Hugging Face API/files, upstream GitHub repositories, runtime release notes, peer-reviewed/technical reports, or direct on-device Apple Silicon measurement).
2. **Separation of Catalog Presence, Execution Compatibility, and Simulation Accuracy**:
   - A high-interest model *may* be registered even when Apple Silicon execution is difficult, experimental, or unbenchmarked.
   - Registration in `models.json` **never** implies the model runs fast or even fits on a consumer Mac.
   - Four independent dimensions are tracked separately on every entry:
     1. **Deployment Type** (`local` vs `cloud_only`)
     2. **Apple Silicon Compatibility Tier** (`verified` / `supported` / `community_port` / `experimental` / `unsupported` / `unknown`)
     3. **Simulation Support Tier** (`full_measured` / `full_estimated` / `memory_only_perf_unknown` / `unverified_metadata_only`)
     4. **Generation / Benchmark Quality** (evaluated qualitatively and never conflated with speed or compatibility)
3. **Honest `Unknown` Handling**:
   - Missing evaluation dimensions are recorded as `null` (`Unknown`) — never filled with plausible placeholder numbers.
   - When verified checkpoint geometry exists (`config.json` / safetensors sizes) without Apple Silicon throughput benchmarks, Silicon Lab classifies the model as `memory_only_perf_unknown`: unified memory capacity and Metal working-set checks still execute accurately (preventing false feasibility claims such as a 763B model on a 24 GB Mac), while throughput displays `Unknown`.
4. **No Cumulative-Download Bias Against New Releases**:
   - Newly published models (0–30 days old) naturally have lower cumulative download totals than legacy 2024 models. The discovery rubric evaluates recent community velocity (likes, rapid MLX/GGUF porting, runtime PRs) alongside downloads.
5. **Japanese & Specialty Domain Overrides**:
   - High-value Japanese models (`Irodori-TTS`, `PLaMo-3-Translate`, `Ruri v3`, `Qwen-Image 2.1`) and niche modality leaders (`SeedVR2`, `HTDemucs`, `Seed-VC`, `Stable Audio 3 Small-SFX`) are explicitly eligible via `overrideReason` rather than being dropped solely by global aggregate score.

---

## 2. Priority Evaluation Rubric (100 Points Provisional)

Every registered model and staged candidate carries a `priorityEvaluation` object using the following weights:

| Criterion | Field | Max Points | Evaluation Basis & Evidence Sources |
|---|---|---:|---|
| Apple Silicon Compatibility | `compatibility` | **25** | Verified on-device MLX/MPS execution (`24–25`), official runtime support (`20–23`), active `mlx-community` / GGUF port (`16–19`), experimental (`8–12`), unsupported (`0`), unverified (`null`) |
| Practical Utility | `practicality` | **20** | Solves a concrete local workflow across the 24 target use cases without mandatory cloud APIs; `null` in automated staging until human review |
| Community Adoption & Attention | `community` | **15** | Combined HF likes, downloads, `mlx-community`/GGUF port downloads, and 30-day release velocity boost (so brand-new releases are not penalized) |
| Freshness & Active Maintenance | `freshness` | **15** | Release recency (`<=30d: 15`, `<=90d: 13`, `<=180d: 11`, `<=365d: 9`, older: `4–8`) and active upstream/runtime commits |
| Memory & Speed Efficiency | `efficiency` | **10** | Unified-memory headroom friendliness (MoE sparsity, staged loading, AdaLN precompute, distilled 4–8 step inference, compact KV); `null` when Apple Silicon runtime performance is unmeasured |
| Japanese Ecosystem Utility | `japaneseUtility` | **10** | Native Japanese training/tokenization/TTS/OCR/RAG/translation strength (`9–10`), solid multilingual Japanese (`6–8`), English-primary (`<=5`), unverified (`null`) |
| Verifiable Technical Documentation | `documentation` | **5** | Public `config.json`, exact `safetensors` metadata, explicit license, architecture paper/model card, and reproducible benchmarks |

> **Important**: In automated staging (`scripts/discover-models.mjs`), `practicality` and `efficiency` are intentionally left `null` (`Unknown`) until human review and Apple Silicon verification occur.

---

## 3. Compatibility & Simulation Tier Definitions

### Apple Silicon Compatibility (`compatibilityStatus`)

| Status | Meaning |
|---|---|
| `verified` | Direct on-device Apple Silicon execution confirmed (either local M5 measurement or primary-source published Apple Silicon empirical report such as Apple ML Research or `arXiv:2611.00843v2`). |
| `supported` | Officially supported by an Apple Silicon runtime (`mlx-lm`, `mlx-vlm`, `mlx-audio`, `mflux`, `llama.cpp`, `Ollama`, `PyTorch MPS`, `Core ML`) with verified weights/ports. |
| `community_port` | Executable via verified third-party/community Apple Silicon conversion (`mlx-community`, `PipeNetwork`, GGUF conversion) without official upstream MLX maintenance. |
| `experimental` | Early/partial runtime PR or fragile MPS fallback; expect missing ops or high variance. |
| `unsupported` | Requires CUDA-only kernels or non-portable ops with no Apple Silicon runtime path. |
| `unknown` | Insufficient evidence to determine Apple Silicon executability. |

### Simulation Support (`simulationSupport`)

| Tier | Memory Modeled | Speed / Time Output | Engine Behavior |
|---|---|---|---|
| `full_measured` | Yes (exact/component-staged) | Anchored to real Apple Silicon benchmark (`Measured` / `Interpolated`) | Requires at least one measured throughput/RTF/time record in `benchmarks.json` (enforced by `scripts/validate-data.ts`). |
| `full_estimated` | Yes (exact/component-staged) | Roofline / architecture-aware analytical estimate (`Estimated`) | Explicit range with calculation notes; never claims `Measured`. |
| `memory_only_perf_unknown` | Yes (verified checkpoint/component geometry) | Strictly `null` (`Unknown`) | Rejects `insufficient_memory` honestly if RAM/Metal limit overflows; otherwise returns `unverified` stating memory fits while speed is Unknown. |
| `unverified_metadata_only` | Rough parameter metadata only | Strictly `null` (`Unknown`) | Always reports `unverified` and `confidence: "unknown"`. |

---

## 4. 12-Stage Model Discovery Pipeline

Implemented in [`scripts/discover-models.mjs`](../scripts/discover-models.mjs) and scheduled weekly via [`.github/workflows/discover-models.yml`](../.github/workflows/discover-models.yml):

1. **Multi-Source Discovery**: Queries 15 Hugging Face trending pipelines, `mlx-community` trending models, Japanese ecosystem queries (`japanese`, `kotoba-whisper`, `yomitoku`, `plamo`, `ruri`, `irodori`), and latest releases of 6 runtimes (`mlx-lm`, `mlx-vlm`, `mlx-audio`, `mflux`, `llama.cpp`, `ComfyUI`).
2. **Family Identification**: Strips quantization/repack suffixes (`-4bit`, `-8bit`, `-GGUF`, `-oQ4e-mtp`, `-mflux`, etc.) via `normalizeModelFamily()`.
3. **Production Deduplication**: Excludes repos and families already present in `public/data/models.json` as well as pure repack mirrors.
4. **Official Metadata Retrieval**: Fetches HF model blobs (`safetensors.total`, weight GB, license) and `config.json`.
5. **Apple Silicon Compatibility Probing**: Searches `mlx-community` and GGUF ports per candidate family.
6. **Port & Quantization Inventory**: Records active MLX and GGUF port URLs and download counts.
7. **Transparent Rubric Scoring**: Computes known criteria while holding `practicality` and `efficiency` at `null`.
8. **Benchmark Availability Check**: Marks new discoveries `missing_apple_silicon_measurement` until verified evidence is supplied.
9. **Simulation Readiness Classification**: Assigns `memory_only_perf_unknown` or `unverified_metadata_only` (never `full_measured`).
10. **Candidate Staging**: Emits structured entries into `public/data/discovery-candidates.json` with `reviewState: "pending_human_review"`.
11. **Automated Validation & PII Guard**: Rejects any local filesystem paths (`/Users/`, `/home/`, `C:\Users\`) and enforces staging-only policy.
12. **Human-Gated Promotion**: CI opens a staging PR modifying **only** `public/data/discovery-candidates.json` (`git diff --exit-code public/data/models.json` is enforced in CI). Unverified models are never auto-merged into production.
