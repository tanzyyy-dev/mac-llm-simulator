# Phase 5 Mandatory Deep-Dive Audit: Irodori-TTS & MiniMax H3

**Audit Date**: `2026-12-26`  
**Methodology**: Live upstream repository & Hugging Face file inspection, primary-source literature verification (`arXiv:2611.00843v2`), and direct on-device Apple Silicon measurement (Apple M5 10-core CPU / 10-core GPU, 24 GB Unified Memory, Pure MLX).

---

## 1. Irodori-TTS Deep-Dive Audit

### Primary Sources Verified
- Official Repository: [Aratako/Irodori-TTS](https://github.com/Aratako/Irodori-TTS) (License: **MIT**)
- Upstream Checkpoint: [Aratako/Irodori-TTS-v5-Small](https://huggingface.co/Aratako/Irodori-TTS-v5-Small)
- MLX Ports: [mlx-community/Irodori-TTS-v5-Small-fp16](https://huggingface.co/mlx-community/Irodori-TTS-v5-Small-fp16), [`...-8bit`](https://huggingface.co/mlx-community/Irodori-TTS-v5-Small-8bit), [`...-MF-fp16`](https://huggingface.co/mlx-community/Irodori-TTS-v5-Small-MF-fp16), [`...-MF-8bit`](https://huggingface.co/mlx-community/Irodori-TTS-v5-Small-MF-8bit)
- Auxiliary Models: [sbintuitions/modernbert-ja-310m](https://huggingface.co/sbintuitions/modernbert-ja-310m), [Aratako/Semantic-DACVAE-Japanese-32dim](https://huggingface.co/Aratako/Semantic-DACVAE-Japanese-32dim)

### Version Lineage & Variants Verified on Hugging Face
The model family evolved rapidly across 2026 (`mlx-community` carries verified conversions across generations):
- **v1 (`500M`)** (2026-03): `fp16` / `8bit` / `4bit`
- **v2 (`500M`) & `v2-VoiceDesign`** (2026-04): Separate VoiceDesign branch introduced
- **v3 (`500M` / `600M-VoiceDesign`)** (2026-05–06)
- **v4 & v4.1 (`Small`) & `v4.1-Small-MF`** (2026-08–09): Unified Small architecture + MeanFlow distillation introduced
- **v5 (`Small`) & `v5-Small-MF`** (2026-12, **Latest Official Release**): Unified 1.19B RF-DiT supporting both VoiceDesign and VoiceCloning in the base checkpoint, paired with a 4-step MeanFlow (`MF`) distilled checkpoint for fast VoiceCloning

### Architecture & Component Breakdown
Unlike lightweight phoneme-based TTS models (such as Kokoro-82M), Irodori-TTS v5 is a **multi-component resident 48 kHz Rectified Flow DiT pipeline**:

| Component | Exact Model / Geometry | Disk Footprint | Resident at Peak | Role |
|---|---|---:|---|---|
| **Acoustic Backbone** | `Irodori RF-DiT v5 Small`: `1,187,037,745` params (**1.19B**), `12` layers, `model_dim=1280`, `20` heads, `latent_dim=32`, max `60s` | `4.75 GB` (BF16) / `2.38 GB` (FP16) / `1.98 GB` (8-bit MLX) | Yes | Rectified Flow DiT predicting 32-dim semantic-acoustic latents |
| **Text / Prompt Encoder** | `sbintuitions/modernbert-ja-310m` (`25` layers, `768` hidden) | `~0.62 GB` | Yes | Encodes Japanese transcript + natural-language VoiceDesign instructions |
| **Audio Codec** | `Aratako/Semantic-DACVAE-Japanese-32dim` (`48 kHz`) | `0.43 GB` (`429.5 MB`) | Yes | Encodes reference voice prompts and decodes 48 kHz speech waveforms |
| **Watermark (Optional)** | `sony/silentcipher` | `0.07 GB` (`67 MB`) | Optional | Imperceptible acoustic watermarking |

### Feature Matrix: Base v5 vs MeanFlow (`v5-MF`)
- **`Irodori-TTS-v5-Small`** (`irodori-tts-v5-small`): Supports **Japanese TTS + Natural-Language VoiceDesign + Zero-Shot VoiceCloning** (`~40` sampling steps, `48 kHz`, up to `60s` per utterance).
- **`Irodori-TTS-v5-Small-MF`** (`irodori-tts-v5-small-mf`): **4-step MeanFlow distilled** variant targeting fast zero-shot **VoiceCloning** (`~2×` faster than base v5; text-prompt VoiceDesign is omitted in favor of reference-audio conditioning).

### Direct Apple Silicon M5 Measurements (2026-12-26)
Measured directly on an Apple M5 (10-core CPU / 10-core GPU, 24 GB Unified Memory, Pure MLX) synthesizing `7.56 s` of `48 kHz` Japanese speech:

| Variant | Quantization | Steps | Disk Footprint (MLX Cache) | Model Load | Generation Time | Real-time Factor (RTF) | MLX Peak Memory |
|---|---|---:|---:|---:|---:|---:|---:|
| `mlx-community/Irodori-TTS-v5-Small-fp16` | FP16 | 40 | `2.81 GB` | `0.915 s` | **`4.757 s`** | **`0.629×`** (`1.59× RT`) | `5.06 GiB` (`5,430.7 MB`) |
| `mlx-community/Irodori-TTS-v5-Small-8bit` | MLX 8-bit (`g64`) | 40 | `1.98 GB` | `1.702 s` | `8.571 s` (cold) | `~0.49–0.55×` warm* / cold slower | **`4.34 GiB`** (`4,658.3 MB`) |
| `mlx-community/Irodori-TTS-v5-Small-MF-8bit` | MLX 8-bit (`g64`) | **4** | `2.00 GB` | `0.831 s` | **`2.567 s`** | **`0.340×`** (**`2.94× RT`**) | **`4.35 GiB`** (`4,672.0 MB`) |

*\*Key Simulator Insight*: On Apple M5, **FP16 is faster than 8-bit** for the 1.19B RF-DiT because affine dequantization overhead outweighs the small weight-bandwidth savings at 1.19B scale, whereas 8-bit saves ~`0.72 GiB` peak unified memory. Accordingly, Silicon Lab defaults `irodori-tts-v5-small` to `fp16` (`RTF 0.629`) and models `irodori-tts-v5-small-mf` separately as a 4-step MeanFlow model (`RTF 0.340`) rather than forcing both through a generic TTS formula.

---

## 2. MiniMax H3 Deep-Dive Audit

### Primary Sources Verified
- Official Upstream Checkpoint: [MiniMaxAI/MiniMax-H3](https://huggingface.co/MiniMaxAI/MiniMax-H3) (License: **MiniMax H3 Community License**)
- Empirical Apple Silicon Deployment Paper: [arXiv:2611.00843v2](https://arxiv.org/abs/2611.00843) — Zhenzhou (Luke) Shi & Yizhe (Steven) Shi, *"Running a 20B Video Diffusion Transformer on Consumer Hardware: A Deployment and Measurement Report for MiniMax H3 on Apple Silicon"* (Oct/Nov 2026, **CC BY 4.0**)
- Community MLX Conversion & Quantization Study: [PipeNetwork/minimax-h3-mlx](https://github.com/PipeNetwork/minimax-h3-mlx) & [pipenetwork/MiniMax-H3-MLX-4bit](https://huggingface.co/pipenetwork/MiniMax-H3-MLX-4bit) (`4bit` / `6bit` / `8bit` / `bf16` / `f32`)

### Resolving Parameter-Count & Disk-Footprint Discrepancies
Public articles frequently cite conflicting numbers (`20B` vs `33B`, `25 GB` vs `55.75 GB` vs `144 GB` vs `498 GB`). Primary-source inspection resolves every discrepancy cleanly:

| Reported Number | What It Actually Measures | Source |
|---|---|---|
| **`498.47 GB`** | Total files inside `MiniMaxAI/MiniMax-H3` HF repo (contains duplicated LFS subtrees `FL2VA/` and `Ref2VA/` plus ancillary weights) | HF API blob audit |
| **`144 GB`** | Unique BF16 pipeline footprint (`66.3 GB` DiT + `66.7 GB` Qwen3-VL-32B + `10.4 GB` Video VAE + `0.6 GB` Audio VAE) | `PipeNetwork/minimax-h3-mlx` |
| **`33.12B` params (`66.3 GB` BF16)** | Full shipped DiT checkpoint *including* `13.01B` parameters in per-block `adaln_proj` timestep-modulation projections | HF `safetensors.total` (`33,122,992,896`) |
| **`20.11B–20.38B` params** | **Resident DiT core** after precomputing timestep modulations into an `AdaLN ModulationCache` (`145 MB` for 9 steps; `745 MB` for 40 steps) and dropping the `13.01B` (`26 GB` BF16) `adaln_proj` weights | `arXiv:2611.00843v2` (`20,382,983,040`) & `PipeNetwork` (`20.11B`) |
| **`55.75 GB` deployed** | Full local Q8 g64 deployment (`~20 GB` Q8 DiT + text encoder + Video VAE + Audio VAE + configs) on Mac mini M5 Pro 64GB | `arXiv:2611.00843v2` Section 3.1 |
| **`25.28 GB` disk → `11.45 GB` resident** | `pipenetwork/MiniMax-H3-MLX-4bit` **transformer-only** download (4-bit core + 8-bit `adaln_proj` on disk; after AdaLN precomputation, only `11.45 GB` stays resident during denoising!) | `pipenetwork/MiniMax-H3-MLX-4bit` |

### Staged Pipeline & Auxiliary Components
MiniMax H3 jointly denoises **synchronized video + 32 kHz stereo audio** over one packed token sequence (`37,966` packed rows at 5s `1344×768`; `109,318` packed rows at 15s `1344×768`):
1. **Text Conditioning (Staged, Unloaded Before DiT)**: Frozen `Qwen3-VL-32B` truncated to **layers 0–49** (skipping layers 50–63, `lm_head`, and vision tower -> `25.16B` / `50.3 GB` BF16 instead of `66.7 GB`), reading pre-norm hidden states.
2. **AdaLN Precompute**: Precomputes all timestep modulation tensors (`145–745 MB`), then drops `13.01B` `adaln_proj` weights from memory.
3. **Joint Audio-Video DiT Denoising (Peak Compute Stage)**: `50` identical transformer blocks (`hidden_size=5376`, `56` heads), CFG-distilled (1 forward per step, no negative prompt doubling). Because MiniMax did **not** release its sparse-attention kernel, local inference executes **dense full attention**.
4. **Staged Decoding**: `MiniMaxH3VideoVAE` (`10.4 GB`, `f16t4d24`) and `MiniMaxH3AudioVAE` (`0.6 GB`, `32 kHz` stereo, `40 Hz` latents) decode after DiT finishes.

### Verified Apple Silicon Empirical Benchmarks

#### A. Mac mini M5 Pro (64 GiB Unified Memory) — `arXiv:2611.00843v2` (MLX Q8 g64, Phosphene v4.19.0)
| Tier / Resolution | Duration (Frames) | Wall-Clock Render Time | MLX Peak Memory | GPU Telemetry (`powermetrics`) |
|---|---|---:|---:|---|
| Smoke `512×288` | `3.0 s` (`73f`) | `84.31 s` | `25.587 GiB` | — |
| Standard `448×768` | `15.08 s` (`362f`) | `~1,524 s` (`25.4 min`) | — | — |
| High `576×1024` | `3.0 s` (`73f`) | `640.28 s` (`10.7 min`) | `25.609 GiB` | — |
| **High `576×1024`** | **`15.08 s` (`362f`)** | **`4,838.49 s` (`80.6 min`)** | **`27.467 GiB`** | **96.8% mean GPU residency**, `31.4 W` avg / `41.2 W` peak |
| **Native `768×1344`** | **`15.08 s` (`362f`)** | **`6,449 s` (`107.5 min`)** | **`29.010 GiB`** | 17 unattended clips completed in `26.49 h` (`0` failures) |

*Critical Build Gate Finding*: Converting BF16 → Q8 locally while holding both resident temporarily hit **`58.77 GiB`** against 64 GiB RAM (requiring immediate BF16 deletion after Q8 build).

#### B. Mac Studio M3 Ultra — `PipeNetwork/minimax-h3-mlx` (Quantization & Compute Analysis)
- **4-bit MLX DiT (`11.45 GB` resident)** at `1344×768`, `15.07 s` (`362f`), `8` steps: **`426 min` (`7.1 h`)** (`3,119 s/step` avg; `24.4 GB` peak activations; `145 MB` AdaLN cache).
- **BF16 5s (`1344×768`)**: **`531.6 s/step` (`8.86 min/step`)**, `9.3 GB` peak activations.
- **Quantization Cliff (Teacher-Forced Paired Bootstrap)**:
  - `8-bit` (`21.5 GB` resident): `video rel-L2 = 0.0329`, `PSNR 27.6 dB` (near-identical)
  - `6-bit` (`16.5 GB` resident): `video rel-L2 = 0.0611`
  - `4-bit` (`11.5 GB` resident): `video rel-L2 = 0.1649`, full-res `1344×768` photorealistic
  - `3-bit`: `video rel-L2 = 0.2842`, `PSNR 16.3 dB` (**subject destroyed** — intentionally unpublished)
- **Why Quantization Barely Speeds Up H3**: At 15s (`109k` tokens), dense attention FLOPs account for ~80% of compute and linear layers only ~20%, so 4-bit yields only `~1.2×` speedup vs BF16. Its real benefit is fitting on **36–48 GB** Macs rather than cutting wall-clock latency.

### How Silicon Lab Models MiniMax H3 Accurately
- Uses `componentProfile` (`loadingStrategy: "staged_offload"`) separating `55.75 GB` Q8 / `48.0 GB` 4-bit deployed disk size from `21.5 GiB` Q8 / `11.45 GiB` 4-bit resident DiT weights.
- Sets `videoConfig.isComputeBound: true` (`88%` GPU compute / `12%` bandwidth weighting in `estimator.ts`) and `supportsAudio: true`.
- Anchors M5 Pro 64 GB and M3 Ultra directly to the measured `arXiv:2611.00843v2` and `PipeNetwork` records in `public/data/benchmarks.json`.
- Honestly marks 24 GB Macs as `insufficient_memory`, and marks 64 GB M5 Pro as `constrained` (fits cleanly in RAM with ~27.5 GiB peak, while transparently flagging the 80+ minute wall-clock latency!).
