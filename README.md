# Silicon Lab — Local AI Hardware Simulator & Video Studio

**Your Mac. Your AI. Your Possibilities.**

Silicon Lab is an interactive, 100% browser-native **3D Apple Silicon AI Hardware Simulator, Synchronized Dual-Mac Race Arena, and Serverless Video Studio**. Run virtual Apple Silicon Macs side-by-side on real multi-model AI workloads, observe live token streaming, coding agent workflows, unified memory pressure, SSD swap / Metal OOM behavior, conceptual thermal & cooling airflow physics, and procedural stereo fan acoustics — then turn any simulation into a downloadable **1080p / 9:16 MP4 or WebM comparison video with synchronized audio** directly inside your browser (zero backend, zero API keys, zero FFmpeg install).

> **Disclaimer**: Silicon Lab is an independent, unofficial open-source project not affiliated with Apple Inc. or any AI model developer. All simulated throughput, thermal/fan telemetry, procedural audio, and generated videos represent **modeled/conceptual simulations**, not physical hardware benchmarks or recordings. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

---

## Screenshots & Before/After Video Quality Comparison (Phase 4)

### Before (Phase 3) vs. After (Phase 4) — Real Exported 1080p30 MP4 Contact Sheets
| Before — Phase 3 Baseline (1080p30, -49.9 dB audio) | After — Phase 4 Cinematic Overhaul (1080p30, -19.1 dB / -0.9 dBFS) |
| :---: | :---: |
| ![Before Contact Sheet](./docs/screenshots/phase4/p4-before-contact-sheet.png) | ![After Contact Sheet](./docs/screenshots/phase4/p4-after-contact-sheet.png) |

### Flagship Exported 1080p30 & 9:16 Vertical Shorts MP4 Frames (Original ACE Music BGM + SA3 SFX/Fan + JA Narration)
| Opening Product Reveal — PMREM Studio Aluminum (`1.2s`) | Synchronized Live Race — Syntax-Colored Agent Stream (`14.5s`) |
| :---: | :---: |
| ![Phase 4 Intro](./docs/screenshots/phase4/p4-video-01-intro.png) | ![Phase 4 Live Race](./docs/screenshots/phase4/p4-video-04-live-race.png) |

| Inside the Machine — Translucent X-Ray & Airflow (`20.2s`) | Final Result — Smartphone-Legible Verdict Banner (`26.5s`) |
| :---: | :---: |
| ![Phase 4 Inside X-Ray](./docs/screenshots/phase4/p4-video-05-inside-xray.png) | ![Phase 4 Verdict](./docs/screenshots/phase4/p4-video-06-verdict.png) |

| 9:16 Vertical Shorts Contact Sheet (`720×1280`, 30s MP4) | 9:16 Vertical Verdict Frame (`26.5s`, SNS Safe Zones) |
| :---: | :---: |
| ![Phase 4 9x16 Sheet](./docs/screenshots/phase4/p4-after-9x16-contact-sheet.png) | ![Phase 4 9x16 Verdict](./docs/screenshots/phase4/p4-video-07-vertical-verdict.png) |

### Upgraded Interactive Cockpit & Quick-Export Video Studio
| Translucent Smoked-Glass Thermal X-Ray View (1440px) | Video Studio — Quick Export, ACE Music BGM & Narration (1440px) |
| :---: | :---: |
| ![Phase 4 Thermal X-Ray](./docs/screenshots/phase4/p4-02-race-thermal-xray-1440.png) | ![Phase 4 Video Studio](./docs/screenshots/phase4/p4-04-video-studio-1440.png) |

> Raw exported `.mp4` binaries are intentionally kept out of Git. Every Phase 4 frame and contact sheet above was extracted via `ffmpeg` from actual browser-rendered `1920×1080 @ 30fps (30.04s, H.264 + 48kHz stereo AAC, mean -19.1 dB / peak -0.9 dBFS)` and `720×1280 @ 30fps (30.04s, H.264 + AAC)` MP4 files with zero server or FFmpeg runtime requirements. Earlier Phase 1–3 archives remain under [`docs/screenshots/`](./docs/screenshots/).

---

## Key Capabilities

- **Race Mode (`Race` — Instant Landing Arena)**:
  - Synchronized dual-Mac execution on a single deterministic clock (`0.5×`–`60×`, seekable) with locked identical model/quantization/backend/ambient conditions.
  - 8 verified official Apple BTO presets, including **Local Coding Agent Race** (`MacBook Air 13" M5 24GB` vs `Mac Studio M5 Max 64GB` running `Phi-4 14B`) and **Memory Stress (`24GB vs 64GB`, 8K→64K)**.
  - Continues running the slower Mac after the faster Mac completes, honestly halts & explains Metal OOM failures without faking results, and provides L/R stereo-panned procedural fan acoustics (strictly silent / 0 RPM on fanless Macs).
- **Live Simulation (`Simulate`)**:
  - Deterministic `SimulationTimeline` engine (`src/sim/`) decoupling physics from wall-clock UI timers.
  - **10-Step Local Coding Agent** (separating CPU/SSD tool runtime from LLM decode `tok/s`, with live code diff & terminal stream), **LLM Streaming** (JA/EN token-density aware), **8K→64K Memory Stress**, and **Multimodal Visualizers** (Image denoising, Video frame synthesis, Music spectrogram, Audio ASR/TTS waveforms, Embedding batches).
  - **6 Interactive 3D Hardware Views** synced live to telemetry: `Product`, `X-Ray`, `Thermal` (conceptual heatmap), `Airflow` (spinning fans / fanless convection), `Memory 3D` (weights, growing KV cache, swap slab, OOM overflow), and `Inference Flow`.
  - Real-time virtual telemetry: per-core CPU bar, GPU/memory-bandwidth load, Unified Memory & SSD Swap, conceptual 2-node RC thermal & fan RPM model, estimated wattage & notebook battery drain.
- **Serverless Video Studio (`Create`)**:
  - Deterministic frame-by-frame browser video synthesis powered by **Mediabunny (`1.66.8`) + WebCodecs + Three.js Offscreen Stage + GSAP + Canvas2D + OfflineAudioContext**, with automatic `Canvas.captureStream` + `MediaRecorder` (+ Web Audio track) fallback.
  - **5 Distinct Templates**: `Hardware Race`, `Memory Stress Test`, `Thermal Endurance`, `Local AI Agent`, `Cinematic Hardware Comparison`.
  - Bespoke **16:9**, **9:16 Vertical Shorts** (with SNS safe-zone margins), and **1:1** compositions; `720p`–`4K` (runtime codec-gated), `30/60fps`, `15/30/60s/custom`, `MP4/WebM`, editable scene captions, auto-extracted event callouts, uniform time-scale across compared Macs, and permanent `SIMULATED PERFORMANCE · NOT A REAL BENCHMARK` disclosures.
- **Full Purchase Configurator & Analysis Suite (`Build` | `Explore` | `Compare` | `Models`)**:
  - Preserves both **Standard Mode** (guided BTO product-page configurator) and **Expert Mode** (collapsible 3-pane cockpit), 7 Pareto-optimized recommendations, **54 live-verified local AI models across 47 families & all 24 use cases** (including Japanese TTS `Irodori-TTS v5`, joint audio-video `MiniMax H3`, `ACE Music V1 Flash`, `Stable Audio 3 SFX`, `Qwen4 35B-A3B`, `GLM-OCR`, `Ruri v3`, `PLaMo-3-Translate`, `Parakeet TDT`, `SeedVR2`, `HTDemucs`, and `Seed-VC`), 4 multi-model operational modes (`Sequential`, `Resident`, `Concurrent`, `Pipeline`), side-by-side matrix + CSV export, JSON export, and lossless URL sharing (`?s=...`).
- **Scientifically Honest Engineering**:
  - Strict separation of **total vs. active parameters** for MoE models (`Qwen3 30B-A3B`, `gpt-oss-20b/120b`, `DeepSeek-R1 671B`), GQA/MHA/DeepSeek MLA KV cache math, binary GiB vs. decimal GB discipline, and macOS `MTLDevice.recommendedMaxWorkingSetSize` limits.
  - Explicit 5-tier provenance: `Measured`, `Interpolated`, `Estimated`, `Conceptual`, `Unknown` — conceptual thermal/acoustic models are never used to drive purchase recommendations.

---

## Tech Stack

- **Core**: React 19, TypeScript (strict mode), Vite 6, Zustand, Zod
- **3D, Motion & Charts**: Three.js, React Three Fiber, Drei, GSAP 3, Framer Motion, Apache ECharts
- **Browser Video & Audio Synthesis**: Mediabunny (`1.66.8`), WebCodecs API, OfflineAudioContext, Web Audio API, MediaRecorder fallback
- **UI & Styling**: Tailwind CSS v4, Radix UI primitives, Lucide Icons
- **Testing & CI/CD**: Vitest, Playwright, ESLint, pnpm, GitHub Actions, GitHub Pages

---

## Getting Started (Local Development)

### Prerequisites
- Node.js 22+
- pnpm 10+

### Install & Run Locally

```bash
pnpm install
pnpm dev
```

Open `http://localhost:5173/` in your browser.

### Validation, Tests & Production Build

```bash
pnpm run validate:data   # Zod schema + BTO + Phase 5 coverage & PII safety checks on public/data/*.json
pnpm run discover:models # 12-stage live HF / mlx-community / runtime discovery -> public/data/discovery-candidates.json (staging only)
pnpm run typecheck       # Strict TypeScript check (tsc -b)
pnpm run lint            # ESLint check
pnpm run test            # Vitest unit tests (simulation, memory, Pareto, Phase 3 timeline/OOM/race/video)
pnpm run build           # Production static build -> dist/
pnpm run test:e2e        # Playwright end-to-end tests (includes live browser video export)
pnpm run check           # Runs validate:data + typecheck + lint + test + build
```

To test a GitHub Pages subpath locally:

```bash
VITE_BASE_PATH=/mac-llm-simulator/ pnpm run build
VITE_BASE_PATH=/mac-llm-simulator/ pnpm preview
```

---

## Deploying to GitHub Pages

Silicon Lab includes a ready-to-use GitHub Actions workflow ([.github/workflows/deploy.yml](./.github/workflows/deploy.yml)) that dynamically resolves the repository subpath (`GITHUB_REPOSITORY`) with zero hardcoded usernames or repo names, includes `public/404.html` SPA redirect handling, requires no COOP/COEP headers, and validates all datasets before building.

### One-Time Repository Setup (Repository Owner)
1. Push the repository to GitHub on branch `main`.
2. Open **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Trigger **Deploy to GitHub Pages** (automatically runs on pushes to `main` or manually via **Actions → Deploy to GitHub Pages → Run workflow**).

---

## Documentation

- [Phase 5: Model Selection Criteria & 12-Stage Discovery Governance](./docs/model-selection-criteria.md)
- [Phase 5: Coverage Audit Across All 24 Local AI Use Cases](./docs/phase5-coverage-audit.md)
- [Phase 5: Deep-Dive Technical Audit — Irodori-TTS & MiniMax H3](./docs/deep-dive-irodori-minimax.md)
- [Phase 5: Apple Silicon Compatibility Matrix (54 Models × 9 Runtimes)](./docs/apple-silicon-compatibility-matrix.md)
- [Phase 5: Model-Specific Simulation Support Matrix](./docs/simulation-support-matrix.md)
- [Phase 5: Live Staged Discovery Candidates Report](./docs/discovery-candidates.md)
- [Phase 4: Product Polish, Sound Design & Cinematic Video Engine](./docs/phase4-polish-and-audio.md)
- [Phase 3: Live Simulation, Race Mode & Video Studio](./docs/phase3-simulation-and-video.md)
- [Static Audio Asset Manifest (`public/assets/audio/manifest.json`)](./public/assets/audio/manifest.json)
- [Architecture Overview](./docs/architecture.md)
- [Implementation Plan](./docs/implementation-plan.md)
- [Simulation Formulas & Known Limitations](./docs/simulation-formulas.md)
- [Data Sources, Licensing & Update Strategy](./docs/data-sources.md)
- [Primary-Source Data Quality Audit Report](./docs/data-audit-report.md)
- [Adding Models, Macs & Benchmarks](./docs/extending-data.md)
- [Contributing Guide](./CONTRIBUTING.md)
- [Third-Party Notices](./THIRD_PARTY_NOTICES.md)

---

## License

Application source code is licensed under the [MIT License](./LICENSE).
Mediabunny is licensed under `MPL-2.0`, GSAP under the GSAP Standard "No Charge" License, and referenced third-party specifications/model cards remain subject to their respective licenses (see [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)).
