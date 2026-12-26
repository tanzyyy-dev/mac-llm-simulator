# Apple Silicon Compatibility Matrix (Phase 5)

**Generated**: `2026-12-26` from [`public/data/models.json`](../public/data/models.json)  
**Legend**: `verified` = direct Apple Silicon execution verified · `supported` = official runtime support · `community_port` = active community MLX/GGUF conversion · `experimental` = partial/early support · `unsupported` = not supported · `unknown` = unverified · `—` = N/A for modality/runtime

| Model | Family | Deployment | Overall Tier | Default Backend | MLX | mflux | mlx-audio | llama.cpp | Ollama | MLC | MPS | Core ML | ONNX | Quants | License |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---:|---|
| **Qwen3 8B** (`qwen3-8b`) | Qwen3 | `local` | **`verified`** | `mlx` | verified | — | — | verified | verified | supported | — | — | — | 7 | Apache-2.0 |
| **Qwen3 30B-A3B (MoE)** (`qwen3-30b-a3b`) | Qwen3 | `local` | **`verified`** | `mlx` | verified | — | — | verified | verified | — | — | — | — | 7 | Apache-2.0 |
| **Qwen3 32B** (`qwen3-32b`) | Qwen3 | `local` | **`verified`** | `mlx` | verified | — | — | verified | verified | — | — | — | — | 7 | Apache-2.0 |
| **Phi-4 14B** (`phi-4-14b`) | Phi-4 | `local` | **`verified`** | `mlx` | verified | — | — | verified | verified | — | — | — | — | 6 | MIT |
| **gpt-oss-20b (MoE)** (`gpt-oss-20b`) | gpt-oss | `local` | **`verified`** | `mlx` | verified | — | — | verified | verified | — | — | — | — | 5 | Apache-2.0 |
| **gpt-oss-120b (MoE)** (`gpt-oss-120b`) | gpt-oss | `local` | **`verified`** | `mlx` | verified | — | — | verified | verified | — | — | — | — | 4 | Apache-2.0 |
| **Llama 3.3 70B Instruct** (`llama-3.3-70b`) | Llama 3.3 | `local` | **`verified`** | `mlx` | verified | — | — | verified | verified | — | — | — | — | 6 | Llama 3.3 Community License |
| **DeepSeek-R1 (671B-A37B MoE/MLA)** (`deepseek-r1-671b`) | DeepSeek-R1 | `local` | **`verified`** | `mlx` | verified | — | — | verified | verified | — | — | — | — | 5 | MIT |
| **Gemma 3 27B IT (Multimodal)** (`gemma-3-27b-it`) | Gemma 3 | `local` | **`verified`** | `mlx` | verified | — | — | verified | verified | — | — | — | — | 7 | Gemma Terms of Use |
| **Gemma 4 31B Multimodal** (`gemma-4-31b-it`) | Gemma 4 | `local` | **`verified`** | `mlx` | verified | — | — | verified | verified | — | — | — | — | 6 | Apache-2.0 |
| **Qwen2.5-VL 7B Instruct** (`qwen2.5-vl-7b`) | Qwen2.5-VL | `local` | **`verified`** | `mlx` | verified | — | — | supported | supported | — | — | — | — | 5 | Apache-2.0 |
| **Qwen3-VL 32B Instruct** (`qwen3-vl-32b`) | Qwen3-VL | `local` | **`verified`** | `mlx` | verified | — | — | supported | supported | — | — | — | — | 4 | Apache-2.0 |
| **FLUX.1 [schnell]** (`flux-1-schnell`) | FLUX.1 | `local` | **`verified`** | `mlx` | verified | verified | — | — | — | — | supported | community_port | — | 4 | Apache-2.0 |
| **FLUX.1 [dev]** (`flux-1-dev`) | FLUX.1 | `local` | **`verified`** | `mlx` | verified | verified | — | — | — | — | supported | — | — | 4 | FLUX.1-dev Non-Commercial License |
| **Stable Diffusion XL 1.0** (`sdxl-base-1.0`) | Stable Diffusion XL | `local` | **`verified`** | `core_ml` | supported | — | — | — | — | — | verified | verified | — | 3 | CreativeML Open RAIL++-M |
| **LTX-Video 2B (0.9.x)** (`ltx-video-2b`) | LTX-Video | `local` | **`supported`** | `mlx` | community_port | — | — | — | — | — | supported | — | — | 3 | LTX-Video Open Weights License |
| **Wan 2.1 T2V 14B** (`wan-2.1-t2v-14b`) | Wan 2.1 | `local` | **`community_port`** | `mlx` | experimental | — | — | — | — | — | community_port | — | — | 4 | Apache-2.0 |
| **HunyuanVideo 13B (Unverified on Apple Silicon)** (`hunyuan-video-13b`) | HunyuanVideo | `local` | **`unknown`** | `pytorch_mps` | — | — | — | — | — | — | unknown | — | — | 3 | Tencent Hunyuan Community License |
| **ACE-Step v1 3.5B** (`ace-step-v1-3.5b`) | ACE-Step | `local` | **`supported`** | `mlx` | community_port | — | — | — | — | — | supported | — | — | 3 | Apache-2.0 |
| **MusicGen Medium 1.5B** (`musicgen-medium-1.5b`) | MusicGen | `local` | **`supported`** | `mlx` | community_port | — | — | — | — | — | supported | — | — | 3 | CC-BY-NC-4.0 (weights) / MIT (code) |
| **Whisper Large v3 Turbo** (`whisper-large-v3-turbo`) | Whisper | `local` | **`verified`** | `mlx` | verified | — | verified | verified | — | — | verified | verified | — | 4 | MIT |
| **Kokoro-82M (TTS)** (`kokoro-82m`) | Kokoro | `local` | **`verified`** | `mlx` | verified | — | verified | — | — | — | verified | — | verified | 2 | Apache-2.0 |
| **Qwen3-Embedding 8B** (`qwen3-embedding-8b`) | Qwen3-Embedding | `local` | **`verified`** | `mlx` | verified | — | — | verified | verified | — | verified | — | — | 5 | Apache-2.0 |
| **BGE-M3 (568M)** (`bge-m3`) | BGE-M3 | `local` | **`verified`** | `mlx` | supported | — | — | — | verified | — | verified | — | verified | 3 | MIT |
| **BGE-Reranker v2-M3 (568M)** (`bge-reranker-v2-m3`) | BGE-M3 | `local` | **`verified`** | `mlx` | supported | — | — | — | — | — | verified | — | verified | 2 | Apache-2.0 |
| **Qwen4 35B-A3B (Hybrid MoE)** (`qwen4-35b-a3b`) | Qwen4 | `local` | **`supported`** | `mlx` | supported | — | — | supported | supported | — | — | — | — | 6 | Apache-2.0 |
| **Nemotron Cascade 3 30B-A3B** (`nemotron-cascade-3-30b-a3b`) | Nemotron Cascade 3 | `local` | **`supported`** | `mlx` | supported | — | — | supported | — | — | — | — | — | 5 | NVIDIA Open Model License |
| **DeepSeek-V4.1-Flash (763B MoE)** (`deepseek-v4.1-flash`) | DeepSeek-V4 | `local` | **`community_port`** | `mlx` | community_port | — | — | experimental | — | — | — | — | — | 3 | MIT |
| **PLaMo-3-Translate 8B** (`plamo-3-translate-8b`) | PLaMo-3 | `local` | **`supported`** | `llama_cpp` | experimental | — | — | supported | supported | — | — | — | — | 5 | PLaMo Community License |
| **GLM-OCR (1.3B)** (`glm-ocr-1.3b`) | GLM-OCR | `local` | **`supported`** | `mlx` | supported | — | — | — | — | — | supported | — | — | 3 | MIT |
| **PaddleOCR-VL (0.96B)** (`paddleocr-vl-0.9b`) | PaddleOCR-VL | `local` | **`supported`** | `mlx` | supported | — | — | — | — | — | supported | — | — | 3 | Apache-2.0 |
| **DeepSeek-OCR-2 (3.4B MoE)** (`deepseek-ocr-2`) | DeepSeek-OCR | `local` | **`community_port`** | `mlx` | community_port | — | — | — | — | — | experimental | — | — | 3 | Apache-2.0 |
| **FLUX.2 [klein] 4B** (`flux-2-klein-4b`) | FLUX.2 | `local` | **`supported`** | `mflux` | supported | supported | — | — | — | — | supported | — | — | 3 | Apache-2.0 |
| **FLUX.3 Image Klein (5.5B)** (`flux-3-image-klein`) | FLUX.3 | `local` | **`community_port`** | `mlx` | community_port | experimental | — | — | — | — | supported | — | — | 3 | BFL Non-Commercial License |
| **Qwen-Image 2.1 (7.1B)** (`qwen-image-2.1`) | Qwen-Image | `local` | **`supported`** | `mflux` | supported | supported | — | — | — | — | supported | — | — | 3 | Qwen Model License |
| **Z-Image-Turbo (6.15B)** (`z-image-turbo-6b`) | Z-Image | `local` | **`supported`** | `mflux` | supported | supported | — | — | — | — | supported | — | — | 3 | Apache-2.0 |
| **SeedVR2 3B (Upscaler)** (`seedvr2-3b`) | SeedVR2 | `local` | **`community_port`** | `mlx` | community_port | — | — | — | — | — | supported | — | — | 3 | Apache-2.0 |
| **MiniMax H3 (Joint Audio-Video DiT)** (`minimax-h3`) | MiniMax H3 | `local` | **`verified`** | `mlx` | verified | — | — | — | — | — | supported | — | — | 3 | MiniMax H3 Community License |
| **LTX-2.5 (Joint Audio-Video)** (`ltx-2.5`) | LTX-2 | `local` | **`community_port`** | `mlx` | community_port | — | — | — | — | — | supported | — | — | 3 | LTX Community License |
| **Wan 2.2 TI2V 5B** (`wan-2.2-ti2v-5b`) | Wan 2.2 | `local` | **`supported`** | `pytorch_mps` | experimental | — | — | — | — | — | supported | — | — | 3 | Apache-2.0 |
| **ACE Music V1 Flash** (`ace-music-v1-flash`) | ACE Music V1 | `local` | **`verified`** | `mlx` | verified | — | — | — | — | — | supported | — | — | 3 | ACE-Music Community License |
| **Stable Audio 3 Small-SFX** (`stable-audio-3-small-sfx`) | Stable Audio 3 | `local` | **`verified`** | `mlx` | verified | — | — | — | — | — | supported | — | — | 2 | Stability AI Community License |
| **Irodori-TTS v5 Small (Japanese VoiceDesign)** (`irodori-tts-v5-small`) | Irodori-TTS | `local` | **`verified`** | `mlx` | verified | — | supported | — | — | — | supported | — | — | 3 | MIT |
| **Irodori-TTS v5 Small MF (4-Step MeanFlow)** (`irodori-tts-v5-small-mf`) | Irodori-TTS | `local` | **`verified`** | `mlx` | verified | — | supported | — | — | — | supported | — | — | 2 | MIT |
| **Qwen3-TTS 12Hz 1.7B** (`qwen3-tts-1.7b`) | Qwen3-TTS | `local` | **`supported`** | `mlx_audio` | supported | — | supported | — | — | — | supported | — | — | 3 | Apache-2.0 |
| **Fish Audio Drama-3 (35.9B MoE TTS)** (`fish-audio-drama-3`) | Fish Audio Drama | `local` | **`community_port`** | `mlx_audio` | community_port | — | community_port | — | — | — | supported | — | — | 3 | Fish Audio Research / Community License |
| **Parakeet TDT 0.6B v3 (ASR)** (`parakeet-tdt-0.6b-v3`) | Parakeet TDT | `local` | **`supported`** | `mlx_audio` | supported | — | supported | — | — | — | — | community_port | supported | 3 | CC-BY-4.0 |
| **HTDemucs (4-Stem Source Separation)** (`htdemucs`) | Demucs | `local` | **`supported`** | `pytorch_mps` | — | — | — | — | — | — | supported | — | community_port | 1 | MIT |
| **SAM-Audio Large (Prompted Separation)** (`sam-audio-large`) | SAM-Audio | `local` | **`community_port`** | `mlx_audio` | community_port | — | community_port | — | — | — | supported | — | — | 2 | SAM License |
| **Seed-VC (Zero-Shot Voice Conversion)** (`seed-vc-v2`) | Seed-VC | `local` | **`supported`** | `pytorch_mps` | unsupported | — | — | — | — | — | supported | — | — | 1 | GPL-3.0 |
| **Ruri v3 310M (Japanese Embedding)** (`ruri-v3-310m`) | Ruri v3 | `local` | **`supported`** | `pytorch_mps` | — | — | — | supported | — | — | supported | — | supported | 3 | Apache-2.0 |
| **Ruri v3 Reranker 310M (Japanese)** (`ruri-v3-reranker-310m`) | Ruri v3 | `local` | **`supported`** | `pytorch_mps` | — | — | — | — | — | — | supported | — | supported | 3 | Apache-2.0 |
| **EmbeddingGemma 2 (744M)** (`embeddinggemma-2`) | EmbeddingGemma | `local` | **`supported`** | `mlx` | supported | — | — | supported | supported | — | supported | — | — | 4 | Apache-2.0 |
| **Qwen3-Reranker 4B** (`qwen3-reranker-4b`) | Qwen3-Reranker | `local` | **`supported`** | `mlx` | supported | — | — | supported | supported | — | supported | — | — | 5 | Apache-2.0 |

## Summary Counts by Compatibility Tier

| Compatibility Tier | Model Count |
|---|---:|
| `verified` | 25 |
| `supported` | 20 |
| `community_port` | 8 |
| `unknown` | 1 |
