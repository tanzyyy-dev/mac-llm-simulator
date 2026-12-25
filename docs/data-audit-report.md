# Silicon Lab — Phase 2 Primary-Source Data Quality Audit Report

**Audit Date**: 2026-12-25

Every hardware entry (`socs.json`, `macs.json`), model specification (`models.json`), and benchmark record (`benchmarks.json`) was audited directly against live primary sources (`apple.com`, `apple.com/jp`, Hugging Face API + `config.json`, Apple Machine Learning Research, and `ggml-org/llama.cpp` Discussion #4167).

---

## 1. Apple Hardware & Official Pricing Audit (`apple.com` & `apple.com/jp`)

| Finding | Previous Value | Verified Primary-Source Truth | Action Taken |
| :--- | :--- | :--- | :--- |
| **Apple M6 CPU Core Topology** | `4 super / 4 perf / 4 eff`, 16-core NE | `apple.com/mac-mini/specs/`: `2 super / 4 perf / 6 eff` (12c) & `Dual 16-core Neural Engine` (32c); `153 GB/s` (16GB) / `170 GB/s` (24GB–32GB) | Corrected `m6-12-12` and added `m6-10-10` (iMac 10c: `2 super / 3 perf / 5 eff`) |
| **Apple M5 CPU Cores & Air GPU Bins** | `0 super / 4 perf / 6 eff`, 10c GPU only | `apple.com/macbook-air/specs/`: `4 super / 6 eff`, 13" base ships with **8-core GPU** ($1,299 / ¥224,800), 10-core GPU is $1,399 / ¥242,800 | Fixed `m5-10-10` CPU split, added `m5-10-8` bin with exact official prices |
| **MacBook Pro 14" M5 Pro (16c GPU) RAM Limit** | Allowed `64GB` | `apple.com/macbook-pro/specs/`: 16-core GPU supports **`24GB` or `48GB` ONLY** (64GB requires 20-core GPU) | Removed invalid `64GB` option from 16c GPU MBP |
| **Mac Studio M5 Ultra (64c GPU) RAM Limit** | Allowed `256GB` | `apple.com/mac-studio/specs/`: 64-core GPU supports **`96GB` ONLY** (`256GB` & `512GB` both require 36c/80c M5 Ultra) | Restricted `m5-ultra-30-64` strictly to `96GB` |
| **M5 Ultra Exact Bus Bandwidth** | `1200 GB/s` | `apple.com`: `1.2TB/s`; `ggml-org/llama.cpp#4167`: `1228 GB/s` | Updated to `1228 GB/s` |
| **Undisclosed M5/M6 Neural Engine TOPS** | Assumed `42` / `48` / `84` TOPS | Apple has not published official TOPS figures for M5/M6 Neural Engine | Set `neuralEngineTops: null` (never invent undisclosed specs) |
| **Current Mac Official Base Prices (US & JP)** | Several Pro/Max/Ultra base SKUs used estimates | Directly parsed live `apple.com/shop/buy-mac/*` & `apple.com/jp/shop/buy-mac/*` JSON-LD / SKU prices (e.g. 14" M5 Pro `$2,499 / ¥429,800`, 14" M5 Max 32c `$4,099 / ¥699,800`, 14" M5 Max 40c `$4,699 / ¥807,800`, 16" M5 Max 40c `$4,999 / ¥849,800`, Mac Studio M5 Max 40c `$3,099 / ¥527,800`, Mac Studio M5 Ultra 80c `$6,799 / ¥1,183,800`, Mac mini M5 Pro 20c `$1,899 / ¥335,800`, iMac 12c `$1,699 / ¥289,800`) | Updated every base SKU price to exact live official US & JP figures; annotated BTO upgrade step estimates transparently |
| **M5 GPU Neural Accelerator Prefill Factor** | Assumed `2.1–2.4x` | Directly verified on `machinelearning.apple.com/research/exploring-llms-mlx-m5` (`3.33x–4.06x` TTFT speedup) AND `ggml-org/llama.cpp#4167` (`3.27x–3.68x` Q4_0 pp512 speedup on M5/Pro/Max vs M4) | Calibrated M5/M6 `prefillAcceleratorMultiplier` to `3.4–3.6x` |

---

## 2. Hugging Face Model & `config.json` Audit (All 25 Models)

All 25 repositories returned HTTP 200 on live Hugging Face API queries. Specific primary-source discrepancies corrected:
- **`gemma-4-31b-it`**: Fixed canonical repo to `google/gemma-4-31B-it` (direct URL), fixed **`headDim: 256`** (previously `128`!), fixed **`maxContextLength: 262144`** (previously `131072`), upgraded provenance to `official`.
- **`qwen3-8b` / `qwen3-30b-a3b` / `qwen3-32b`**: Fixed native `maxContextLength` to **`40960`** matching `config.json` `max_position_embeddings` (with explicit note that 131K requires YaRN).
- **`qwen3-vl-32b`**: Fixed direct URL to `https://huggingface.co/Qwen/Qwen3-VL-32B-Instruct` and **`maxContextLength: 262144`**.
- **`qwen2.5-vl-7b`**: Fixed **`maxContextLength: 128000`** (previously `32768`).
- **`deepseek-r1-671b`**: Fixed **`maxContextLength: 163840`** (previously `131072`).
- **`ace-step-v1-3.5b`**: Fixed canonical Hugging Face namespace to `ACE-Music/ACE-Step-v1-3.5B`.

---

## 3. Benchmarks Provenance Purge (`benchmarks.json`)

- **Audit Finding**: Direct inspection of `filipstrand/mflux/README.md`, `ml-explore/mlx-examples/whisper/README.md`, `Blaizzy/mlx-audio/README.md`, `Blaizzy/mlx-vlm/README.md`, and `ggml-org/llama.cpp/discussions/4167` revealed that the Phase 1 benchmark entries for Qwen3-32B, Llama-3.3-70B, FLUX, Whisper, and Kokoro were **not** verbatim on those exact linked pages (`llama.cpp#4167` benchmarks Llama 7B, not Qwen3-32B!).
- **Remediation**: Removed all 12 unsubstantiated `"measured"` records from `benchmarks.json` so Silicon Lab **never** displays a false `Measured` badge. Replaced them with 3 verbatim primary-source records from Apple Machine Learning Research (`https://machinelearning.apple.com/research/exploring-llms-mlx-m5`, Table 1), while calibrating our Roofline model (`Estimated`) against Apple ML Research and `ggml-org/llama.cpp#4167`.
