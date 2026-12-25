# Silicon Lab — Local AI Hardware Simulator

**Your Mac. Your AI. Your Possibilities.**

Silicon Lab is an interactive, client-side 3D hardware simulator and local AI workload analyzer purpose-built for **Apple Silicon Macs**. Combine multiple AI models across 7 categories, simulate real unified memory physics and category-specific inference throughput, explore official Apple BTO configurations on a 3D Pareto frontier, and compare candidate Macs side-by-side — all 100% locally in your browser with zero backend or API keys required.

> **Disclaimer**: Silicon Lab is an independent, unofficial open-source project not affiliated with Apple Inc. or any AI model developer. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

---

## Screenshots

### Build My Mac — 3D Hardware & Simulation Cockpit (Dark / Light)
| 3D Mac Studio & Auto-Recommendations | Schematic Exploded View |
| :---: | :---: |
| ![Build My Mac Dark](./docs/screenshots/01-build-mac-3d-dark.png) | ![Exploded View 3D](./docs/screenshots/02-mac-3d-exploded.png) |

### Volumetric Unified Memory 3D & OOM Shortfall Detection
| Unified Memory Space (96 GiB + Metal GPU Ceiling) | Insufficient Memory Overflow Visualization (16 GiB Air) |
| :---: | :---: |
| ![Unified Memory 3D](./docs/screenshots/03-unified-memory-3d.png) | ![Memory OOM 3D](./docs/screenshots/04-memory-3d-oom.png) |

### Conceptual Inference Flow & 3D Pareto Performance Landscape
| Multi-Stage RAG Pipeline Inference Flow | 3D Pareto Frontier (Price × Perf × Headroom) |
| :---: | :---: |
| ![Inference Flow 3D](./docs/screenshots/05-inference-flow-3d.png) | ![Performance Landscape 3D](./docs/screenshots/06-performance-landscape-3d.png) |

### Cross-Configuration Comparison, Model Explorer, Light Mode & Mobile
| Compare Macs (Side-by-Side Matrix & Chart) | Model Explorer (25 Curated Open-Weight Models) |
| :---: | :---: |
| ![Compare Macs](./docs/screenshots/07-compare-macs.png) | ![Model Explorer](./docs/screenshots/08-model-explorer.png) |

| Light Mode (English / USD) | Responsive Mobile Layout (390px) |
| :---: | :---: |
| ![Light Mode English](./docs/screenshots/09-light-mode-en.png) | ![Mobile Responsive](./docs/screenshots/10-mobile-responsive.png) |

---

## Key Capabilities

- **4 Integrated Modes Sharing Live State**:
  - **Build My Mac**: Compose multi-model workloads, receive 7 Pareto-optimized recommendations (`Minimum Cost`, `Best Value`, `Balanced`, `Performance`, `Headroom`, `Portable`, `Desktop`), and customize official BTO specs in real time.
  - **Explore My Mac**: Select any current or legacy Apple Silicon Mac (`M1` through `M6` / `M5 Pro` / `M5 Max` / `M5 Ultra` / `M3 Ultra` / `M2 Ultra`) and inspect compatibility across the entire 25-model catalog.
  - **Compare Macs**: Side-by-side matrix (up to 5 Macs), baseline deltas, newly unlocked catalog models per upgrade, ECharts visual breakdown, and **CSV Export**.
  - **Model Explorer**: Search and filter open-weight models by category, verification status, architecture, and license with direct Hugging Face provenance links.
- **Multi-Model & 7-Category Simulation**:
  - Supports **Language (LLM)**, **Vision & Multimodal (VLM)**, **Image Generation**, **Video Generation**, **Music Generation**, **Audio & Speech (ASR/TTS)**, and **Embedding & Reranking**.
  - 4 operational modes: **Sequential**, **Resident**, **Concurrent** (with memory-bandwidth & GPU compute contention), and **Pipeline** (ordered stages with per-stage keep-loaded / unload memory timelines).
  - 9 ready-to-use multi-model presets (Local Coding Assistant, Private RAG Pipeline, Multimodal Assistant, Image/Video/Music Creation Studios, Real-Time Voice Assistant, All-in-One Local AI Workstation).
- **Scientifically Honest Simulation Engine**:
  - Strict separation of **total vs. active parameters** for MoE models (`Qwen3 30B-A3B`, `gpt-oss-20b/120b`, `DeepSeek-R1 671B`), exact **GQA / MHA / DeepSeek MLA** KV cache math, and **binary GiB vs. decimal GB** discipline.
  - Models macOS `MTLDevice.recommendedMaxWorkingSetSize` limits (66.7%–75%) with optional `sysctl iogpu.wired_limit_mb` toggle — never treating SSD swap as GPU RAM.
  - Explicit 4-tier data confidence (`Measured`, `Interpolated`, `Estimated`, `Unknown`), realistic prediction ranges, 7-state compatibility verdicts (`Comfortable`, `Runnable`, `Tight`, `Constrained`, `Insufficient Memory`, `Unsupported`, `Unverified`), and honest `Unverified` handling without fabricated numbers.
- **Interactive 3D Workspace + Full 2D Fallback**:
  - Procedural Three.js / React Three Fiber 3D models for all 6 Mac form factors (`MacBook Air`, `MacBook Pro`, `Mac mini`, `Mac Studio`, `iMac`, `Mac Pro`) with schematic Exploded View, Volumetric Unified Memory prism, Conceptual Inference Flow, and 3D Pareto Landscape.
  - Lazy-loaded WebGL bundle, `prefers-reduced-motion` support, tab-visibility frame pausing, and full interactive 2D fallback when WebGL is unavailable or `2D Lite` is enabled.
- **Sharing, Persistence & Localization**:
  - Japanese / English (`ja` / `en`), `JPY ¥` / `USD $`, Dark / Light themes, `localStorage` persistence, lossless URL state sharing (`?s=...`), JSON configuration export, and CSV comparison export.

---

## Tech Stack

- **Core**: React 19, TypeScript (strict mode), Vite 6, Zustand, Zod
- **3D & Charts**: Three.js, React Three Fiber, Drei, Apache ECharts (tree-shaken modular build)
- **UI & Styling**: Tailwind CSS v4, Radix UI primitives, Lucide Icons, Framer Motion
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
pnpm run test            # Vitest unit tests (simulation, memory, Pareto, URL codec)
pnpm run build           # Production static build -> dist/
pnpm run test:e2e        # Playwright end-to-end tests
pnpm run check           # Runs validate:data + typecheck + lint + test + build
```

To test a GitHub Pages subpath locally:

```bash
VITE_BASE_PATH=/mac-llm-simulator/ pnpm run build
VITE_BASE_PATH=/mac-llm-simulator/ pnpm preview
```

---

## Deploying to GitHub Pages

Silicon Lab includes a ready-to-use GitHub Actions workflow ([.github/workflows/deploy.yml](./.github/workflows/deploy.yml)) that dynamically resolves the repository subpath (`GITHUB_REPOSITORY`) with zero hardcoded usernames or repo names, includes `public/404.html` SPA redirect handling, and validates all datasets before building.

### One-Time Repository Setup (Repository Owner)
1. Push the repository to GitHub on branch `main`.
2. Open **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Trigger **Deploy to GitHub Pages** (automatically runs on pushes to `main` or manually via **Actions → Deploy to GitHub Pages → Run workflow**).

---

## Documentation

- [Architecture Overview](./docs/architecture.md)
- [Implementation Plan](./docs/implementation-plan.md)
- [Simulation Formulas & Known Limitations](./docs/simulation-formulas.md)
- [Data Sources, Licensing & Update Strategy](./docs/data-sources.md)
- [Adding Models, Macs & Benchmarks](./docs/extending-data.md)
- [Contributing Guide](./CONTRIBUTING.md)
- [Third-Party Notices](./THIRD_PARTY_NOTICES.md)

---

## License

Application source code is licensed under the [MIT License](./LICENSE).
Referenced third-party specifications, model cards, and open-weight models remain subject to their respective licenses (see [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)).
