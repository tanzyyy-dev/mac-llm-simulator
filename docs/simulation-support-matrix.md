# Model-Specific Simulation Support Matrix (Phase 5)

**Generated**: `2026-12-26` from [`public/data/models.json`](../public/data/models.json) & [`public/data/benchmarks.json`](../public/data/benchmarks.json)  
**Invariant**: Every `full_measured` row has >=1 real measured throughput/time/RTF benchmark in `benchmarks.json`. Every `memory_only_perf_unknown` row computes unified memory accurately while returning strictly `null` (`Unknown`) for speed/runtime.

| Model | Category | Architecture | Total / Active Params | Memory Strategy | Simulation Support | Benchmarks | Key Model-Specific Details |
|---|---|---|---|---|---|---:|---|
| **Qwen3 8B** (`qwen3-8b`) | `language` | `dense_transformer` | 8.19B dense | parameter-based | **`full_estimated`** | 1 | apple-mlx-m5-qwen3-8b-4bit |
| **Qwen3 30B-A3B** (`qwen3-30b-a3b`) | `language` | `moe_transformer` | 30.5B / 3.3B MoE | parameter-based | **`full_estimated`** | 1 | apple-mlx-m5-qwen3-30b-a3b-4bit |
| **Qwen3 32B** (`qwen3-32b`) | `language` | `dense_transformer` | 32.8B dense | parameter-based | **`full_estimated`** | 0 | general_llm, reasoning, coding |
| **Phi-4 14B** (`phi-4-14b`) | `language` | `dense_transformer` | 14.7B dense | parameter-based | **`full_estimated`** | 0 | general_llm, reasoning, coding |
| **gpt-oss-20b** (`gpt-oss-20b`) | `language` | `moe_transformer` | 21B / 3.6B MoE | parameter-based | **`full_estimated`** | 1 | apple-mlx-m5-gpt-oss-20b-4bit |
| **gpt-oss-120b** (`gpt-oss-120b`) | `language` | `moe_transformer` | 117B / 5.1B MoE | parameter-based | **`full_estimated`** | 0 | general_llm, reasoning, coding, agent |
| **Llama 3.3 70B** (`llama-3.3-70b`) | `language` | `dense_transformer` | 70.6B dense | parameter-based | **`full_estimated`** | 0 | general_llm, coding |
| **DeepSeek-R1 671B** (`deepseek-r1-671b`) | `language` | `moe_mla_transformer` | 671B / 37B MoE | parameter-based | **`full_estimated`** | 0 | MLA compressed KV |
| **Gemma 3 27B** (`gemma-3-27b-it`) | `vision_multimodal` | `vlm_transformer` | 27.4B dense | parameter-based | **`full_estimated`** | 0 | general_llm, vlm, document_parsing |
| **Gemma 4 31B** (`gemma-4-31b-it`) | `vision_multimodal` | `vlm_transformer` | 31B dense | parameter-based | **`full_estimated`** | 0 | general_llm, reasoning, vlm, document_parsing |
| **Qwen2.5-VL 7B** (`qwen2.5-vl-7b`) | `vision_multimodal` | `vlm_transformer` | 8.29B dense | parameter-based | **`full_estimated`** | 0 | vlm, ocr, document_parsing |
| **Qwen3-VL 32B** (`qwen3-vl-32b`) | `vision_multimodal` | `vlm_transformer` | 33.4B dense | parameter-based | **`full_estimated`** | 0 | vlm, ocr, document_parsing, reasoning |
| **FLUX.1 schnell** (`flux-1-schnell`) | `image_generation` | `dit_image` | 12B dense | parameter-based | **`full_estimated`** | 0 | image_generation |
| **FLUX.1 dev** (`flux-1-dev`) | `image_generation` | `dit_image` | 12B dense | parameter-based | **`full_estimated`** | 0 | image_generation |
| **SDXL 1.0** (`sdxl-base-1.0`) | `image_generation` | `unet_image` | 2.6B dense | parameter-based | **`full_estimated`** | 0 | image_generation |
| **LTX-Video 2B** (`ltx-video-2b`) | `video_generation` | `dit_video` | 2B dense | parameter-based | **`full_estimated`** | 0 | video_generation |
| **Wan 2.1 14B** (`wan-2.1-t2v-14b`) | `video_generation` | `dit_video` | 14B dense | parameter-based | **`full_estimated`** | 0 | video_generation |
| **HunyuanVideo 13B** (`hunyuan-video-13b`) | `video_generation` | `dit_video` | 13B dense | parameter-based | **`unverified_metadata_only`** | 0 | video_generation |
| **ACE-Step 3.5B** (`ace-step-v1-3.5b`) | `music_generation` | `flow_music` | 3.5B dense | parameter-based | **`full_estimated`** | 0 | music_generation |
| **MusicGen 1.5B** (`musicgen-medium-1.5b`) | `music_generation` | `autoregressive_music` | 1.5B dense | parameter-based | **`full_estimated`** | 0 | music_generation |
| **Whisper v3 Turbo** (`whisper-large-v3-turbo`) | `audio_speech` | `asr_encoder_decoder` | 0.809B dense | parameter-based | **`full_estimated`** | 0 | asr |
| **Kokoro-82M** (`kokoro-82m`) | `audio_speech` | `tts_lightweight` | 0.082B dense | parameter-based | **`full_estimated`** | 0 | tts |
| **Qwen3-Embed 8B** (`qwen3-embedding-8b`) | `embedding_reranking` | `dense_embedding` | 7.57B dense | parameter-based | **`full_estimated`** | 0 | embedding |
| **BGE-M3** (`bge-m3`) | `embedding_reranking` | `dense_embedding` | 0.568B dense | parameter-based | **`full_estimated`** | 0 | embedding |
| **BGE-Reranker v2** (`bge-reranker-v2-m3`) | `embedding_reranking` | `cross_encoder_reranker` | 0.568B dense | parameter-based | **`full_estimated`** | 0 | reranking |
| **Qwen4 35B-A3B** (`qwen4-35b-a3b`) | `language` | `hybrid_linear_moe_transformer` | 56.82B / 3B MoE | `monolithic` (2 components) | **`full_estimated`** | 0 | Hybrid KV: 10/40 full-attn layers |
| **Nemotron Cascade 3** (`nemotron-cascade-3-30b-a3b`) | `language` | `hybrid_linear_moe_transformer` | 31.58B / 3.2B MoE | parameter-based | **`full_estimated`** | 0 | Hybrid KV: 12/52 full-attn layers |
| **DeepSeek-V4.1-Flash** (`deepseek-v4.1-flash`) | `language` | `moe_mla_transformer` | 763.21B / 38B MoE | `monolithic` (1 components) | **`memory_only_perf_unknown`** | 0 | MLA compressed KV |
| **PLaMo-3-Translate 8B** (`plamo-3-translate-8b`) | `language` | `dense_transformer` | 8.53B dense | parameter-based | **`full_estimated`** | 0 | translation, general_llm |
| **GLM-OCR 1.3B** (`glm-ocr-1.3b`) | `vision_multimodal` | `ocr_vlm` | 1.33B dense | parameter-based | **`full_estimated`** | 0 | ocr, document_parsing, vlm |
| **PaddleOCR-VL** (`paddleocr-vl-0.9b`) | `vision_multimodal` | `ocr_vlm` | 0.96B dense | parameter-based | **`full_estimated`** | 0 | ocr, document_parsing, vlm |
| **DeepSeek-OCR-2** (`deepseek-ocr-2`) | `vision_multimodal` | `ocr_vlm` | 3.39B / 0.57B MoE | parameter-based | **`memory_only_perf_unknown`** | 0 | ocr, document_parsing |
| **FLUX.2 klein 4B** (`flux-2-klein-4b`) | `image_generation` | `dit_image` | 3.88B dense | `staged_offload` (2 components) | **`full_estimated`** | 0 | image_generation, image_editing |
| **FLUX.3 Klein** (`flux-3-image-klein`) | `image_generation` | `dit_image` | 5.55B dense | parameter-based | **`memory_only_perf_unknown`** | 0 | image_generation, image_editing |
| **Qwen-Image 2.1** (`qwen-image-2.1`) | `image_generation` | `dit_image` | 7.12B dense | `staged_offload` (2 components) | **`full_estimated`** | 0 | image_generation, image_editing |
| **Z-Image-Turbo** (`z-image-turbo-6b`) | `image_generation` | `dit_image` | 6.15B dense | parameter-based | **`full_estimated`** | 0 | image_generation |
| **SeedVR2 3B** (`seedvr2-3b`) | `image_generation` | `diffusion_upscaler` | 3B dense | parameter-based | **`memory_only_perf_unknown`** | 0 | image_upscaling, video_editing |
| **MiniMax H3** (`minimax-h3`) | `video_generation` | `omni_av_dit` | 33.12B dense | `staged_offload` (5 components) | **`full_measured`** | 3 | AdaLN precompute (20.38B resident DiT); Joint Video+Audio; GPU compute-bound; arxiv-2611-00843-minimax-h3-m5pro-high-15s, arxiv-2611-00843-minimax-h3-m5pro-native-15s, pipenetwork-minimax-h3-m3ultra-4bit-15s |
| **LTX-2.5** (`ltx-2.5`) | `video_generation` | `omni_av_dit` | 19B dense | `staged_offload` (2 components) | **`memory_only_perf_unknown`** | 0 | Joint Video+Audio; GPU compute-bound |
| **Wan 2.2 5B** (`wan-2.2-ti2v-5b`) | `video_generation` | `dit_video` | 5B dense | parameter-based | **`full_estimated`** | 0 | GPU compute-bound |
| **ACE Music V1 Flash** (`ace-music-v1-flash`) | `music_generation` | `staged_music_lm_dit` | 8B dense | `staged_offload` (4 components) | **`full_measured`** | 1 | local-m5-ace-music-v1-flash-4bit |
| **Stable Audio 3 SFX** (`stable-audio-3-small-sfx`) | `music_generation` | `dit_sfx` | 0.568B dense | `staged_offload` (3 components) | **`full_measured`** | 1 | local-m5-stable-audio-3-small-sfx-60s |
| **Irodori-TTS v5** (`irodori-tts-v5-small`) | `audio_speech` | `rf_dit_tts` | 1.19B dense | `resident_multi` (4 components) | **`full_measured`** | 2 | local-m5-irodori-tts-v5-small-fp16, local-m5-irodori-tts-v5-small-8bit |
| **Irodori-TTS v5 MF** (`irodori-tts-v5-small-mf`) | `audio_speech` | `rf_dit_tts` | 1.19B dense | `resident_multi` (2 components) | **`full_measured`** | 1 | local-m5-irodori-tts-v5-small-mf-8bit |
| **Qwen3-TTS 1.7B** (`qwen3-tts-1.7b`) | `audio_speech` | `tts_lightweight` | 1.92B dense | parameter-based | **`full_estimated`** | 0 | tts, voice_design, voice_cloning |
| **Fish Drama-3** (`fish-audio-drama-3`) | `audio_speech` | `moe_transformer` | 35.9B / 2.4B MoE | `resident_multi` (2 components) | **`memory_only_perf_unknown`** | 0 | tts, voice_cloning, voice_design |
| **Parakeet TDT 0.6B** (`parakeet-tdt-0.6b-v3`) | `audio_speech` | `asr_encoder_decoder` | 0.627B dense | parameter-based | **`full_estimated`** | 0 | asr |
| **HTDemucs** (`htdemucs`) | `audio_speech` | `audio_source_separation` | 0.042B dense | `monolithic` (1 components) | **`memory_only_perf_unknown`** | 0 | source_separation |
| **SAM-Audio Large** (`sam-audio-large`) | `audio_speech` | `audio_source_separation` | 2.6B dense | parameter-based | **`memory_only_perf_unknown`** | 0 | source_separation |
| **Seed-VC** (`seed-vc-v2`) | `audio_speech` | `voice_conversion` | 0.45B dense | parameter-based | **`memory_only_perf_unknown`** | 0 | voice_conversion |
| **Ruri v3 310M** (`ruri-v3-310m`) | `embedding_reranking` | `dense_embedding` | 0.315B dense | parameter-based | **`full_estimated`** | 0 | embedding |
| **Ruri v3 Reranker** (`ruri-v3-reranker-310m`) | `embedding_reranking` | `cross_encoder_reranker` | 0.315B dense | parameter-based | **`full_estimated`** | 0 | reranking |
| **EmbeddingGemma 2** (`embeddinggemma-2`) | `embedding_reranking` | `dense_embedding` | 0.744B dense | parameter-based | **`full_estimated`** | 0 | embedding |
| **Qwen3-Reranker 4B** (`qwen3-reranker-4b`) | `embedding_reranking` | `cross_encoder_reranker` | 4.02B dense | parameter-based | **`full_estimated`** | 0 | reranking |

## Summary Counts by Simulation Support Tier

| Simulation Support Tier | Model Count |
|---|---:|
| `full_estimated` | 39 |
| `unverified_metadata_only` | 1 |
| `memory_only_perf_unknown` | 9 |
| `full_measured` | 5 |
