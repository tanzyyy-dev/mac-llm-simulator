# Silicon Lab — Local AI Hardware Simulator & Video Studio

**Your Mac. Your AI. Your Possibilities.**

Silicon Lab is an interactive, 100% browser-native **3D Apple Silicon AI Hardware Simulator, Synchronized Dual-Mac Race Arena, and Serverless Video Studio**. Run virtual Apple Silicon Macs side-by-side on real multi-model AI workloads, observe live token streaming, coding agent workflows, unified memory pressure, SSD swap / Metal OOM behavior, conceptual thermal & cooling airflow physics, and procedural stereo fan acoustics — then turn any simulation into a downloadable **1080p / 9:16 MP4 or WebM comparison video with synchronized audio** directly inside your browser (zero backend, zero API keys, zero FFmpeg install).

> **Disclaimer**: Silicon Lab is an independent, unofficial open-source project not affiliated with Apple Inc. or any AI model developer. All simulated throughput, thermal/fan telemetry, procedural audio, and generated videos represent **modeled/conceptual simulations**, not physical hardware benchmarks or recordings. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

---

## Screenshots & Real Exported Video Frames (Phase 3)

### Race Mode & Live Simulation (Instrument Cockpit)
| Dual-Mac Synchronized Coding Agent Race (1440px) | Thermal View & 24GB vs 64GB Memory Pressure / Swap |
| :---: | :---: |
| ![Race Mode 1440px](./docs/screenshots/phase3/p3-01-race-mode-1440.png) | ![Race Thermal & Memory Stress](./docs/screenshots/phase3/p3-02-race-thermal-oom.png) |

| Live Simulate — 10-Step Coding Agent + Hardware Telemetry | 3D Airflow View (Conceptual Fan & Convection) |
| :---: | :---: |
| ![Live Simulate Agent 1440px](./docs/screenshots/phase3/p3-03-simulate-agent-1440.png) | ![Airflow 3D View](./docs/screenshots/phase3/p3-04-simulate-airflow-3d.png) |

### Video Studio & Real Browser-Exported MP4 Frames (Mediabunny + WebCodecs + OfflineAudioContext)
| Video Studio — 16:9 Hardware Race Editor (1440px) | Video Studio — 9:16 Vertical Shorts Preview |
| :---: | :---: |
| ![Video Studio 16:9](./docs/screenshots/phase3/p3-05-video-studio-1440.png) | ![Video Studio 9:16](./docs/screenshots/phase3/p3-06-video-studio-9x16.png) |

| Exported 1080p30 MP4 Frame — 3D Intro (`1.5s`) | Exported 1080p30 MP4 Frame — Synchronized Live Race (`14.0s`) |
| :---: | :---: |
| ![Exported MP4 Intro](./docs/screenshots/phase3/p3-video-frame-01-intro.png) | ![Exported MP4 Live Race](./docs/screenshots/phase3/p3-video-frame-02-live-race.png) |

| Exported 1080p30 MP4 Frame — Memory, Thermal & Power (`22.0s`) | Exported 1080p30 MP4 Frame — Final Verdict (`26.5s`) |
| :---: | :---: |
| ![Exported MP4 Telemetry](./docs/screenshots/phase3/p3-video-frame-03-telemetry.png) | ![Exported MP4 Verdict](./docs/screenshots/phase3/p3-video-frame-04-verdict.png) |

| Exported 9:16 Vertical Shorts MP4 Frame (`7.0s`) | Mobile Race Mode (390px, Zero Overflow) |
| :---: | :---: |
| ![Exported 9:16 Vertical Frame](./docs/screenshots/phase3/p3-video-frame-05-vertical-9x16.png) | ![Mobile 390px](./docs/screenshots/phase3/p3-08-mobile-race-390.png) |

> Raw exported `.mp4` binaries are intentionally kept out of Git to keep the repository lightweight. Every frame above was extracted via `ffmpeg` from actual browser-exported `1920×1080 @ 30fps (30.0s, H.264 + 48kHz stereo AAC)` and `720×1280 @ 30fps (15.0s, H.264 + AAC)` MP4 files rendered 100% client-side. Earlier Phase 1 & Phase 2 archives remain under [`docs/screenshots/`](./docs/screenshots/).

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
  - Preserves both **Standard Mode** (guided BTO product-page configurator) and **Expert Mode** (collapsible 3-pane cockpit), 7 Pareto-optimized recommendations, 25 curated models across 7 categories, 4 multi-model operational modes (`Sequential`, `Resident`, `Concurrent`, `Pipeline`), side-by-side matrix + CSV export, JSON export, and lossless URL sharing (`?s=...`).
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
pnpm run validate:data   # Zod schema + BTO physical integrity checks on public/data/*.json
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

- [Phase 3: Live Simulation, Race Mode & Video Studio](./docs/phase3-simulation-and-video.md)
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
