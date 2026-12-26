# Phase 5 Coverage Audit Report (24 Local AI Use Cases)

**Audit Date**: `2026-12-26`  
**Production Catalog**: [`public/data/models.json`](../public/data/models.json) (`schemaVersion: 2.0.0`)  
**Measured Benchmarks**: [`public/data/benchmarks.json`](../public/data/benchmarks.json) (`11` verified Apple Silicon records)

---

## 1. Executive Summary (Families vs. Variants vs. Quantizations)

Rather than inflating headline model counts with duplicate quantization repacks, Silicon Lab tracks **Model Families**, **Registered Variants**, and **Quantization Configurations** separately:

| Metric | Before Phase 5 | After Phase 5 | Delta |
|---|---:|---:|---:|
| **Registered Models (Variants)** | 25 | **54** | **+29** |
| **Distinct Model Families** | 21 | **47** | **+26** |
| **Quantization Configurations** | 115 | **202** | **+87** |
| **Covered Requested Use Cases (24 + Translation)** | 13 / 24 | **24 / 24 (+ Translation = 25/25)** | **100% coverage** |
| **Apple Silicon Verified (`verified` tier)** | 19 | **23** | **+4** |
| **Apple Silicon Supported / Community Port (`supported` + `community_port`)** | 5 | **30** | **+25** |
| **Unverified / Unknown (Intentional Honesty)** | 1 | **1** (`hunyuan-video-13b`) | — |
| **Measured Benchmark Records (`benchmarks.json`)** | 3 | **11** | **+8** |
| **Full Measured Throughput Models (`full_measured`)** | 0* | **5** (`minimax-h3`, `ace-music-v1-flash`, `stable-audio-3-small-sfx`, `irodori-tts-v5-small`, `irodori-tts-v5-small-mf`) | **+5** |
| **Memory-Modeled / Speed-Unknown (`memory_only_perf_unknown`)** | 0 | **9** (honest RAM checks, zero fabricated speeds) | **+9** |

*\*Note: The 3 pre-existing Apple ML Research M5 LLM benchmarks report verified `memoryPeakGiB` and M5-vs-M4 speedup ratios rather than verbatim raw tok/s, so `qwen3-8b`, `qwen3-30b-a3b`, and `gpt-oss-20b` remain honestly labeled `full_estimated` for throughput.*

---

## 2. Read-Only Developer Local Environment Audit (Privacy-Scrubbed)

A read-only inspection of the developer's Apple Silicon workstation (Apple M5 10c/10c, 24 GB Unified Memory, 512 GB SSD) uncovered **6 locally installed AI model families** that were missing or only partially represented in the prior catalog:

| Local Model Family | Modality / Role | Runtime Observed | Verified On-Disk Size | Phase 5 Action & Measurement |
|---|---|---|---:|---|
| **Irodori-TTS v5 Small & MF** | Japanese 48 kHz TTS / VoiceDesign / VoiceCloning | Pure MLX (`fp16`, `8bit`, `MF-8bit`) | `1.98–2.81 GB` (MLX) + `0.43 GB` codec | **Registered & Live Measured** (`fp16` RTF `0.629` / `5.06 GiB`; `MF-8bit` RTF `0.340` / `4.35 GiB`) |
| **ACE Music V1 Flash** | Full Vocal & Instrumental Song Generation | Pure MLX 4-bit (4-stage) | `12.73 GB` total (`LM` + `Drafter` + `DiT` + `Decoder`) | **Registered & Measured** (149s song in `93.71s`, RTF `0.629`, `5.87 GiB` peak!) |
| **Stable Audio 3 Small-SFX** | Sound Effects & Ambient Soundscapes | Pure MLX (`--free-models`, 8-step) | `1.62 GB` (`DiT` + `T5-Gemma` + `S-AME`) | **Registered & Measured** (60s stereo SFX in `1.78s`, `33.7× RT`, `1.72 GiB` peak!) |
| **HTDemucs** | 4-Stem Audio Source Separation | PyTorch MPS | `0.08 GB` (`80 MB`) | **Registered** (`memory_only_perf_unknown`, MIT) |
| **Whisper Large v3 Turbo** | Multilingual / Japanese ASR | MLX (`fp16` `1.5 GB`, `q4` `0.44 GB`) | `0.44–1.50 GB` | **Verified & Enriched** with `mlx_audio` runtime compatibility |
| **Depth-Anything-V2-Small** | Monocular Depth Estimation (CV utility) | PyTorch / Transformers | `0.095 GB` (`95 MB`) | **Deferred** (auxiliary CV utility outside core generative/RAG workloads) |

*Privacy Guarantee*: Zero personal user paths, usernames, or private directories appear anywhere in `public/data/*.json` (enforced programmatically by `scripts/validate-data.ts` and `tests/unit/phase5-discovery.test.ts`).

---

## 3. Granular Coverage Audit Across All 24 Requested Use Cases

Because many modern models are multi-capability (e.g., `Qwen4-35B-A3B` spans LLM, Reasoning, Coding, Agent, and VLM; `MiniMax H3` spans Video Generation, AV Joint Generation, and Ref-based Video Editing), the table below reports coverage per capability tag alongside distinct families and quantization counts:

| # | Requested Use Case (`capabilityTag`) | Pre-Phase 5 Models | Post-Phase 5 Models | Distinct Families | Quant Configs | Apple Silicon Verified/Supported | Measured Perf | Memory-Only Unknown | Representative Models |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---|
| 1 | 汎用LLM (`general_llm`) | 10 | **14** | 12 | 77 | 14 | 0 | 1 | Qwen4 35B-A3B, Qwen3-30B-A3B, Nemotron Cascade 3, DeepSeek-V4.1-Flash, Gemma 4 31B |
| 2 | Reasoning (`reasoning`) | 8 | **11** | 9 | 62 | 11 | 0 | 1 | DeepSeek-R1, DeepSeek-V4.1-Flash, Qwen4 35B-A3B, Nemotron Cascade 3, gpt-oss-120b |
| 3 | Coding (`coding`) | 8 | **11** | 9 | 61 | 11 | 0 | 1 | Qwen4 35B-A3B, Qwen3 32B, Nemotron Cascade 3, gpt-oss-20b/120b, Phi-4 |
| 4 | Agent (`agent`) | 3 | **6** | 5 | 31 | 6 | 0 | 1 | Qwen4 35B-A3B, Nemotron Cascade 3, Qwen3 30B-A3B, gpt-oss-20b/120b, DeepSeek-V4.1-Flash |
| 5 | Vision Language Model (`vlm`) | 4 | **8** | 8 | 36 | 8 | 0 | 1 | Gemma 4 31B, Qwen3-VL 32B, Qwen4 35B-A3B, GLM-OCR, PaddleOCR-VL |
| 6 | OCR (`ocr`) | 2 | **5** | 5 | 21 | 5 | 0 | 1 | **GLM-OCR 1.3B**, **PaddleOCR-VL 0.96B**, **DeepSeek-OCR-2**, Qwen3-VL 32B |
| 7 | 文書解析 (`document_parsing`) | 4 | **7** | 7 | 31 | 7 | 0 | 1 | **GLM-OCR 1.3B**, **PaddleOCR-VL 0.96B**, **DeepSeek-OCR-2**, Gemma 4 31B, Qwen3-VL 32B |
| 8 | 画像生成 (`image_generation`) | 3 | **7** | 6 | 21 | 7 | 0 | 1 | **FLUX.2 klein 4B**, **FLUX.3 Klein**, **Qwen-Image 2.1**, **Z-Image-Turbo**, FLUX.1 |
| 9 | 画像編集 (`image_editing`) | 0 | **3** | 3 | 9 | 3 | 0 | 1 | **FLUX.2 klein 4B**, **FLUX.3 Klein**, **Qwen-Image 2.1** |
| 10 | 画像高解像度化 (`image_upscaling`) | 0 | **1** | 1 | 3 | 1 | 0 | 1 | **SeedVR2 3B** (Apache-2.0, MLX INT8 port) |
| 11 | 動画生成 (`video_generation`) | 3 | **6** | 6 | 17 | 5 | **1** | 1 | **MiniMax H3**, **LTX-2.5**, **Wan 2.2 TI2V 5B**, LTX-Video 2B, Wan 2.1 14B, HunyuanVideo (Unverified) |
| 12 | 動画編集 (`video_editing`) | 0 | **4** | 4 | 12 | 4 | **1** | 2 | **MiniMax H3 (Ref2VA)**, **LTX-2.5**, **Wan 2.2 TI2V 5B**, **SeedVR2 3B** |
| 13 | 映像・音声同時生成 (`av_joint_generation`) | 0 | **2** | 2 | 6 | 2 | **1** | 1 | **MiniMax H3** (32kHz stereo + video), **LTX-2.5** |
| 14 | 音楽生成 (`music_generation`) | 2 | **3** | 3 | 8 | 3 | **1** | 0 | **ACE Music V1 Flash**, ACE-Step v1 3.5B, MusicGen Medium |
| 15 | 効果音生成 (`sfx_generation`) | 0 | **1** | 1 | 2 | 1 | **1** | 0 | **Stable Audio 3 Small-SFX** (M5 measured `33.7× RT`) |
| 16 | 環境音生成 (`ambient_sound`) | 0 | **1** | 1 | 2 | 1 | **1** | 0 | **Stable Audio 3 Small-SFX** |
| 17 | 音声合成 (`tts`) | 1 | **5** | 4 | 13 | 5 | **2** | 1 | **Irodori-TTS v5**, **Irodori-TTS v5 MF**, **Qwen3-TTS 1.7B**, **Fish Drama-3**, Kokoro-82M |
| 18 | ボイスデザイン (`voice_design`) | 0 | **3** | 3 | 9 | 3 | **1** | 1 | **Irodori-TTS v5 Small**, **Qwen3-TTS 1.7B**, **Fish Audio Drama-3** |
| 19 | ボイスクローニング (`voice_cloning`) | 0 | **4** | 3 | 11 | 4 | **2** | 1 | **Irodori-TTS v5**, **Irodori-TTS v5 MF**, **Qwen3-TTS 1.7B**, **Fish Drama-3** |
| 20 | 音声変換 (`voice_conversion`) | 0 | **1** | 1 | 1 | 1 | 0 | 1 | **Seed-VC** (zero-shot speech & singing VC) |
| 21 | 音声認識 (`asr`) | 1 | **2** | 2 | 7 | 2 | 0 | 0 | **Parakeet TDT 0.6B v3** (3.43M MLX dl), Whisper Large v3 Turbo |
| 22 | 音源分離 (`source_separation`) | 0 | **2** | 2 | 3 | 2 | 0 | 2 | **HTDemucs** (MIT, 80 MB), **SAM-Audio Large** (MLX port) |
| 23 | Embedding (`embedding`) | 2 | **4** | 4 | 14 | 4 | 0 | 0 | **Ruri v3 310M**, **EmbeddingGemma 2**, Qwen3-Embedding 8B, BGE-M3 |
| 24 | Reranking (`reranking`) | 1 | **3** | 3 | 10 | 3 | 0 | 0 | **Ruri v3 Reranker 310M**, **Qwen3-Reranker 4B**, BGE-Reranker v2-M3 |
| + | 翻訳 (`translation`) | 0 | **1** | 1 | 5 | 1 | 0 | 0 | **PLaMo-3-Translate 8B** (PFN official GGUF) |

---

## 4. Japanese Ecosystem Gap Closure

Phase 5 specifically audited Japanese local AI workflows across Hugging Face, `mlx-community`, and Japanese developer communities, closing **7 critical gaps**:
1. **Japanese 48 kHz TTS / VoiceDesign / VoiceCloning**: Added `Irodori-TTS v5 Small` & `Irodori-TTS v5 Small MF` (MIT, live M5 measured) + `Qwen3-TTS 1.7B` (Apache-2.0, `mlx-audio`).
2. **Japanese Local Translation**: Added `PLaMo-3-Translate 8B` (`pfnet/plamo-3-translate-8b-GGUF`, >109k combined downloads across PFN's 0.8B–31B GGUF series).
3. **Japanese RAG Embedding & Reranking**: Added `cl-nagoya/ruri-v3-310m` (369k dl) and `cl-nagoya/ruri-v3-reranker-310m` (59k dl), both Apache-2.0 ModernBERT-ja 8K-context models.
4. **Japanese / CJK Document OCR**: Added `GLM-OCR 1.3B` (143.7k MLX downloads) and `PaddleOCR-VL 0.96B`.
5. **Japanese Typography in Image Generation**: Added `Qwen-Image 2.1` (`mlx-community/Qwen-Image-2.1-mflux-q4`, 14.6k dl).
6. **Japanese Voice / Singing Conversion**: Added `Seed-VC`.

---

## 5. Deferred & Rejected Models (With Explicit Reasons)

Models discovered during live December 2026 research that were **intentionally NOT promoted** into `public/data/models.json` yet:

| Discovered Model / Repo | Category | Decision | Explicit Reason |
|---|---|---|---|
| `CohereLabs/cohere-transcribe-2.0` (`2.15B` ASR) | ASR | **Staged Candidate** | Released Dec 2026 (high priority, Apache-2.0, MLX + 3.44M GGUF dl); staged in `discovery-candidates.json` for Phase 6 review & M5 RTF measurement. |
| `openbmb/VoxCPM2` (`2.29B` TTS) | TTS | **Staged Candidate** | High adoption (1.49M HF dl, 20.5k MLX 8-bit dl, Apache-2.0); staged for human review to avoid duplicating `Qwen3-TTS` / `Irodori-TTS` before verifying Japanese prosody & M5 RTF. |
| `mistralai/NemoChonk-Nano-95B-A7B-Preview` | VLM / LLM | **Staged Candidate** | Preview tag + missing public `config.json` in primary repo (`config: null`); wait for stable release with verifiable KV geometry. |
| `meta-models/Muse-Glimmer-1.5-30B` | VLM | **Staged Candidate** | Brand-new Dec 2026 Apache-2.0 30B VLM (`mlx-community` + GGUF); staged pending Apple Silicon validation. |
| `zai-org/GLM-5.4` (`754B`, `780 GB`) | LLM | **Staged Candidate** | Exceeds single-node 512 GB Mac Studio in native precision; requires extreme <3-bit quant verification before promotion. |
| `kandinskylab/Kandinsky-ImageSR-2.0` (`3.96B` MIT) | Upscaling | **Staged Candidate** | Strong MIT upscaler with GGUF ports; currently lacks MLX port (covered by `SeedVR2-3B` in Phase 5). |
| `kotaro-kinoshita/yomitoku` | Japanese OCR | **Deferred (Pipeline Suite)** | Multi-model Python pipeline (1,737 GitHub stars) bundling separate layout/OCR/table PyTorch checkpoints rather than a single HF model spec; requires multi-component pipeline profiling first. |
| `kotoba-tech/kotoba-whisper-v2.2` | Japanese ASR | **Deferred (Fine-tune Variant)** | Whisper-v3 Japanese distilled derivative; Whisper v3 Turbo architecture is already modeled and `kotoba-whisper` can be added as a preset/variant once MLX conversion sizes are verified. |
| `baidu/Unlimited-OCR` (`3.34B` MIT) | OCR | **Deferred (Redundant)** | Same 12L/1280H/64E MoE geometry as `DeepSeek-OCR-2`; deferred until Apple Silicon MLX port matures. |
| `TenStrip/10Eros-Max` (`903 GB` multi-pack) | Video | **Rejected** | Unclear license (`other`), unverified monolithic multi-checkpoint dump without reproducible Apple Silicon documentation. |
| `mlx-community/*-Uncensored` / `*-abliterated` / `*-GGUF` repacks | Multiple | **Rejected (Duplicate Repacks)** | Community quantizations/ablations of already-registered base models; handled via `supportedQuantizations` & `runtimeCompatibility` rather than polluting catalog rows. |
| Cloud-only proprietary APIs (GPT-5, Claude, Gemini API, Sora, Suno) | Multiple | **Rejected (Cloud Only)** | `deploymentType: "cloud_only"` — cannot execute locally on Apple Silicon unified memory. |
