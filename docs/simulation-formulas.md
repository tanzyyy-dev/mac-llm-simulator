# Silicon Lab — Simulation Formulas & Methodology

This document records the mathematical models implemented in `src/engine/` and their explicit limitations.

## 1. Units Convention

- **Unified Memory & Tensor Footprints**: Binary **GiB** ($1\text{ GiB} = 1024^3\text{ bytes}$). Apple Silicon DRAM modules use JEDEC binary capacities (e.g., an advertised 64 GB unified memory Mac provides 64 GiB of physical DRAM).
- **SSD Storage Footprint**: Decimal **GB / TB** ($1\text{ GB} = 10^9\text{ bytes}$), matching Apple SSD tier labeling. Conversion factor: $1\text{ GiB} = 1.073741824\text{ GB}$.

## 2. Memory Model (`src/engine/memory/calculator.ts`)

### 2.1 Model Weights
$$\text{Weights}_{\text{GiB}} = \frac{P_{\text{total}} \times 10^9 \times b_{\text{eff}}}{8 \times 1024^3} + W_{\text{aux}}$$

- **$P_{\text{total}}$** is strictly the **total parameter count** in billions. For Mixture-of-Experts (MoE) models (e.g. Qwen3 30B-A3B, gpt-oss-120b, DeepSeek-R1 671B), **all** parameters reside in memory, never just active parameters.
- **$b_{\text{eff}}$** is effective bits-per-weight including quantization block/group scale & bias metadata (e.g. `mlx_4bit` ≈ 4.50 bpw, `q4_k_m` ≈ 4.85 bpw, `q8_0` / `mlx_8bit` ≈ 8.50 bpw, `fp16` / `bf16` = 16.0 bpw).
- **$W_{\text{aux}}$** accounts for auxiliary encoders (e.g., T5-XXL + CLIP + VAE for FLUX/LTX/Wan; SigLIP ViT for Gemma 3/4 / Qwen-VL).

### 2.2 KV Cache (Transformer Architecture-Aware)
- **Standard MHA / GQA**:
  $$\text{KV}_{\text{GiB}} = \frac{2 \cdot L \cdot n_{\text{kv}} \cdot d_{\text{head}} \cdot S_{\text{eff}} \cdot B \cdot b_{\text{kv}}}{1024^3}$$
- **DeepSeek MLA (Multi-head Latent Attention)**:
  $$\text{KV}_{\text{GiB}} = \frac{L \cdot (d_{\text{kv\_lora}} + d_{\text{rope}}) \cdot S_{\text{eff}} \cdot B \cdot b_{\text{kv}}}{1024^3}$$
- For Vision-Language models, attached images add resolution-scaled vision tokens to $S_{\text{eff}}$.

### 2.3 Metal GPU Working Set Limit (`recommendedMaxWorkingSetSize`)
macOS reserves unified memory for the kernel and CPU workloads by default:
- $\le 16\text{ GiB}$: ~66.7%
- $24\text{ GiB}$: ~68.0%
- $32\text{ GiB}$: ~70.0%
- $\ge 36\text{ GiB}$: ~75.0%

Users may optionally toggle the `sysctl iogpu.wired_limit_mb` override in Workload Studio (capped to keep a safe macOS kernel floor). **SSD swap is never treated as GPU memory.**

## 3. Multi-Model Operational Modes (`src/engine/workloads/simulator.ts`)

| Mode | Weights Allocation | KV / Activations | Resource Contention | Reload Overhead |
| :--- | :--- | :--- | :--- | :--- |
| **Sequential** | $\max_i W_i$ | $\max_i (\text{KV}_i + A_i)$ | None (100% BW & GPU) | SSD load per model switch |
| **Resident** | $\sum_i W_i$ | $\max_i (\text{KV}_i + A_i)$ | None (instant switch) | None after initial load |
| **Concurrent** | $\sum_i W_i$ | $\sum_i (\text{KV}_i + A_i)$ | Split BW & GPU ($\frac{1}{N} \cdot \eta_{\text{sched}}$) | None |
| **Pipeline** | Peak across ordered stages based on `keepLoadedAfterStep` | Active stage $\text{KV}_k + A_k$ | Sequential stage execution | Applied only when stage was unloaded |

## 4. Performance Estimation Hierarchy (`src/engine/performance/estimator.ts`)

1. **`measured` (±8–10% range)**: Direct match against a verbatim primary-source Apple Silicon benchmark anchor `(model, soc, backend, quant)` (e.g., Apple ML Research Table 1 M5 MLX 4-bit measurements).
2. **`interpolated` (±16–18% range)**: Anchored to a verbatim measured benchmark of the same model on another Apple Silicon SoC, scaled by unified memory bandwidth ratio (including M6's official memory-dependent bandwidth: `153 GB/s` at 16GB vs `170 GB/s` at 24GB/32GB), quantization bit-width ratio, backend efficiency, and GPU compute ratio.
3. **`estimated` (±22–28% range)**: Category-specific analytical Roofline model (used honestly whenever no verbatim primary-source tok/s measurement exists on the cited page):
   - **LLM/VLM Decode**: Memory-bandwidth limited using **active parameters** ($P_{\text{active}}$) + active KV cache read per generated token.
   - **LLM/VLM Prefill**: Compute-bound Roofline utilizing GPU FP16 TFLOPS × M5/M6 per-GPU-core Neural Accelerator multiplier (`3.4–3.6×`, calibrated against Apple ML Research TTFT results; standalone Neural Engine TOPS are **never** added to MLX/llama.cpp!).
   - **Image / Video Diffusion**: Spatio-temporal pixel & frame scaling mixed across GPU compute (65–72%) and memory bandwidth (28–35%), with fanless thermal derating on long generations.
   - **Music / Audio / Embedding**: Category-native metrics (Real-time Factor, streaming mode, batch tokens/sec).
4. **`unknown`**: Returned whenever a model is marked `unverified` on Apple Silicon (e.g., HunyuanVideo 13B) or the selected backend/precision is unsupported.

## 5. Known Limitations

- Prediction ranges represent physical model and measurement spread — they are **not** statistical confidence intervals.
- Actual throughput varies with macOS version, MLX/llama.cpp compiler kernel updates, FlashAttention flags, ambient temperature, and background processes.
- Discontinued legacy Macs display `"Price unknown"` rather than fluctuating secondary-market prices.
