# Staged AI Model Discovery Candidates (Phase 5)

**Generated**: `2026-12-26T02:31:32.430Z` by `scripts/discover-models.mjs`  
**Policy**: `STAGING_ONLY_NEVER_AUTO_MERGE_TO_MODELS_JSON` (human review required before promoting into `public/data/models.json`)

## Pipeline Scan Summary

- Total upstream repos discovered across 15 HF pipelines + `mlx-community` + Japanese queries: **186**
- Already covered in production `models.json`: **35**
- Community quant/repack mirrors filtered out: **28**
- Novel upstream candidates staged for review: **24**

## Tracked Apple Silicon Runtime Releases

| Runtime Repository | Latest Tag | Published At | Release URL |
|---|---|---|---|
| `ml-explore/mlx-lm` | `v0.32.2` | 2026-10-16 | [Release](https://github.com/ml-explore/mlx-lm/releases/tag/v0.32.2) |
| `Blaizzy/mlx-vlm` | `v0.8.6` | 2026-12-21 | [Release](https://github.com/Neywa-Labs/mlx-vlm/releases/tag/v0.8.6) |
| `Blaizzy/mlx-audio` | `v0.6.13` | 2026-12-21 | [Release](https://github.com/Neywa-Labs/mlx-audio/releases/tag/v0.6.13) |
| `filipstrand/mflux` | `v.0.25.0` | 2026-12-18 | [Release](https://github.com/mflux-community/mflux/releases/tag/v.0.25.0) |
| `ggml-org/llama.cpp` | `v1.2.0` | 2026-12-16 | [Release](https://github.com/ggml-org/llama.cpp/releases/tag/v1.2.0) |
| `comfyanonymous/ComfyUI` | `v0.50.0` | 2026-12-23 | [Release](https://github.com/Comfy-Org/ComfyUI/releases/tag/v0.50.0) |

## Staged Novel Candidates (Pending Human Review)

> *Note*: `Practicality` and `Efficiency` remain `null` (`Unknown`) until manual validation and on-device Apple Silicon testing.

| Candidate Repo | Category | Release | Downloads | Likes | Params / Weight | License | AS Compat | MLX / GGUF Ports | Known Score | Sim Readiness |
|---|---|---|---:|---:|---|---|---|---|---:|---|
| [`meta-llama/Meta-Llama-3-8B-Instruct`](https://huggingface.co/meta-llama/Meta-Llama-3-8B-Instruct) | `language` | 2024-04 | 487,722 | 8,100 | 8.03B / 32.12 GB | llama3 | `supported` | MLX:5 / GGUF:5 | 44/60 | `memory_only_perf_unknown` |
| [`pyannote/speaker-diarization-community-1`](https://huggingface.co/pyannote/speaker-diarization-community-1) | `audio_speech` | 2025-04 | 4,914,395 | 6,450 | 0.03 GB | cc-by-4.0 | `supported` | MLX:0 / GGUF:1 | 42/60 | `memory_only_perf_unknown` |
| [`pyannote/speaker-diarization-3.1`](https://huggingface.co/pyannote/speaker-diarization-3.1) | `audio_speech` | 2023-11 | 5,454,941 | 6,292 | Unknown | mit | `unknown` | MLX:0 / GGUF:0 | 22/35 | `unverified_metadata_only` |
| [`black-forest-labs/flux-3-image-klein-comfy`](https://huggingface.co/black-forest-labs/flux-3-image-klein-comfy) | `image_generation` | 2026-10 | 1,142,575 | 5,846 | 93.71 GB | other | `supported` | MLX:0 / GGUF:5 | 58/70 | `memory_only_perf_unknown` |
| [`abenzerps/Qwen-Image-2.1-Turbo-Quantized`](https://huggingface.co/abenzerps/Qwen-Image-2.1-Turbo-Quantized) | `image_generation` | 2026-09 | 316,043 | 5,753 | 91.38 GB | other | `unknown` | MLX:0 / GGUF:0 | 36/45 | `memory_only_perf_unknown` |
| [`nvidia/personaplex-7b-v1`](https://huggingface.co/nvidia/personaplex-7b-v1) | `audio_speech` | 2025-12 | 291,313 | 3,110 | 8.37B / 17.13 GB | other | `supported` | MLX:0 / GGUF:3 | 47/60 | `memory_only_perf_unknown` |
| [`mistralai/NemoChonk-Nano-95B-A7B-Preview`](https://huggingface.co/mistralai/NemoChonk-Nano-95B-A7B-Preview) | `vision_multimodal` | 2026-12 | 47,052 | 2,781 | 63.29 GB | other | `supported` | MLX:3 / GGUF:5 | 64/70 | `memory_only_perf_unknown` |
| [`krea/Krea-2-Turbo`](https://huggingface.co/krea/Krea-2-Turbo) | `image_generation` | 2026-06 | 85,544 | 2,385 | 12.82B / 61.95 GB | other | `supported` | MLX:0 / GGUF:5 | 45/60 | `memory_only_perf_unknown` |
| [`chatrlabs/Qwen-Image-2.1-Uncensored-Omni-Quantized`](https://huggingface.co/chatrlabs/Qwen-Image-2.1-Uncensored-Omni-Quantized) | `image_generation` | 2026-11 | 1,888,310 | 2,338 | 187.04 GB | other | `unknown` | MLX:0 / GGUF:0 | 38/45 | `memory_only_perf_unknown` |
| [`stabilityai/stable-audio-open-1.0`](https://huggingface.co/stabilityai/stable-audio-open-1.0) | `music_generation` | 2024-05 | 21,322 | 2,252 | 1.21B / 10.15 GB | other | `supported` | MLX:0 / GGUF:1 | 40/60 | `memory_only_perf_unknown` |
| [`SulphurAI/Sulphur-2-base`](https://huggingface.co/SulphurAI/Sulphur-2-base) | `video_generation` | 2026-05 | 87,443 | 2,246 | 187.38 GB | unknown | `supported` | MLX:0 / GGUF:5 | 43/60 | `memory_only_perf_unknown` |
| [`meta-models/Muse-Glimmer-1.5-30B`](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B) | `vision_multimodal` | 2026-12 | 64,525 | 1,932 | 29.78B / 59.55 GB | apache-2.0 | `supported` | MLX:3 / GGUF:5 | 57/60 | `memory_only_perf_unknown` |
| [`ideogram-ai/Ideogram-4.6-dev-Comfy`](https://huggingface.co/ideogram-ai/Ideogram-4.6-dev-Comfy) | `image_generation` | 2026-12 | 585,496 | 1,751 | 56.21 GB | other | `supported` | MLX:0 / GGUF:1 | 53/60 | `memory_only_perf_unknown` |
| [`MiniMaxAI/MiniMax-H3-Image`](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image) | `image_generation` | 2026-11 | 1,043,023 | 1,698 | 203.97 GB | other | `supported` | MLX:0 / GGUF:5 | 58/70 | `memory_only_perf_unknown` |
| [`ideogram-ai/Ideogram-4.6-dev`](https://huggingface.co/ideogram-ai/Ideogram-4.6-dev) | `image_generation` | 2026-12 | 12,181 | 1,529 | 9.28B / 37.95 GB | other | `supported` | MLX:1 / GGUF:5 | 55/60 | `memory_only_perf_unknown` |
| [`kandinskylab/Kandinsky-ImageSR-2.0`](https://huggingface.co/kandinskylab/Kandinsky-ImageSR-2.0) | `image_generation` | 2026-11 | 18,916 | 1,493 | 3.96B / 8.1 GB | mit | `supported` | MLX:0 / GGUF:5 | 49/60 | `memory_only_perf_unknown` |
| [`openbmb/VoxCPM2`](https://huggingface.co/openbmb/VoxCPM2) | `audio_speech` | 2026-04 | 1,487,354 | 1,392 | 2.29B / 4.96 GB | apache-2.0 | `supported` | MLX:3 / GGUF:5 | 60/70 | `memory_only_perf_unknown` |
| [`CohereLabs/cohere-transcribe-2.0`](https://huggingface.co/CohereLabs/cohere-transcribe-2.0) | `audio_speech` | 2026-12 | 64,960 | 1,392 | 2.15B / 4.29 GB | apache-2.0 | `supported` | MLX:5 / GGUF:5 | 66/70 | `memory_only_perf_unknown` |
| [`TenStrip/10Eros-Max`](https://huggingface.co/TenStrip/10Eros-Max) | `video_generation` | 2026-08 | 0 | 1,287 | 903.04 GB | other | `supported` | MLX:0 / GGUF:5 | 54/70 | `memory_only_perf_unknown` |
| [`larryvrh/MiniMax-H3-Turbo-Lora`](https://huggingface.co/larryvrh/MiniMax-H3-Turbo-Lora) | `video_generation` | 2026-08 | 151,245 | 1,257 | 112.3 GB | apache-2.0 | `unknown` | MLX:0 / GGUF:0 | 34/45 | `memory_only_perf_unknown` |
| [`LoyalAI/loyal-6gb`](https://huggingface.co/LoyalAI/loyal-6gb) | `language` | 2026-12 | 467,677 | 1,024 | 6.16 GB | apache-2.0 | `supported` | MLX:0 / GGUF:5 | 60/70 | `memory_only_perf_unknown` |
| [`llamaindex/OCRia-nano`](https://huggingface.co/llamaindex/OCRia-nano) | `vision_multimodal` | 2026-11 | 96,807 | 927 | 0.08 GB | other | `unknown` | MLX:0 / GGUF:0 | 36/45 | `memory_only_perf_unknown` |
| [`ai4bharat/indic-parler-tts`](https://huggingface.co/ai4bharat/indic-parler-tts) | `audio_speech` | 2024-10 | 243,722 | 882 | 0.94B / 3.75 GB | apache-2.0 | `unknown` | MLX:0 / GGUF:0 | 20/35 | `memory_only_perf_unknown` |
| [`zai-org/GLM-5.4`](https://huggingface.co/zai-org/GLM-5.4) | `language` | 2026-12 | 9,103 | 860 | 753.99B / 780.24 GB | other | `supported` | MLX:0 / GGUF:5 | 55/60 | `memory_only_perf_unknown` |
