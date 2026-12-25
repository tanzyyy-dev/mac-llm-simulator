# Silicon Lab — Local AI Hardware Simulator

**Your Mac. Your AI. Your Possibilities.**

Silicon Lab is an interactive, client-side 3D hardware simulator and local AI workload analyzer purpose-built for **Apple Silicon Macs**. Combine multiple AI models across 7 categories, simulate real unified memory physics and category-specific inference throughput, explore official Apple BTO configurations on a 3D Pareto frontier, and compare candidate Macs side-by-side — all 100% locally in your browser with zero backend or API keys required.

> **Disclaimer**: Silicon Lab is an independent, unofficial open-source project not affiliated with Apple Inc. or any AI model developer. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

---

## Screenshots (Phase 2 — Standard Mode & Expert Mode)

### Standard Mode — Guided Product-Page Experience (Dark / Light)
| Opening Hero, Live Recommendation & Step 1 | Step 3 — Recommended Mac Studio 3D Showcase |
| :---: | :---: |
| ![Standard Hero Dark](./docs/screenshots/after/after-01-standard-1440-hero-dark.png) | ![Mac Studio 3D](./docs/screenshots/after/after-02-standard-1440-studio-3d.png) |

| Step 3 — MacBook Pro 14" Space Black 3D | Step 4 — Apple Store-Style Official BTO Customizer |
| :---: | :---: |
| ![MacBook Pro 3D](./docs/screenshots/after/after-03-standard-1440-mbp-3d.png) | ![BTO Customizer](./docs/screenshots/after/after-04-standard-1440-bto-step.png) |

| Step 6 & 7 — Side-by-Side Compare & 3D Memory Deep Dive | Light Mode (1440px) |
| :---: | :---: |
| ![Compare and 3D Memory](./docs/screenshots/after/after-05-standard-1440-details-3d.png) | ![Light Mode](./docs/screenshots/after/after-06-standard-1440-light.png) |

### Refined Expert Mode & Multi-Viewport Responsiveness
| Expert Mode — 3-Pane Cockpit with Collapsible Panes | Mobile Standard Mode (390px) |
| :---: | :---: |
| ![Expert Mode 1440px](./docs/screenshots/after/after-09-expert-1440.png) | ![Mobile 390px](./docs/screenshots/after/after-10-mobile-390.png) |

> Phase 1 "Before" screenshots are archived under [`docs/screenshots/before/`](./docs/screenshots/before/) alongside all Phase 2 "After" captures (`1280px`, `1440px`, `1920px`, and `390px`) under [`docs/screenshots/after/`](./docs/screenshots/after/).

---

## Key Capabilities

- **Dual Interface Experiences Sharing 100% Live State (`Standard` | `Expert`)**:
  - **Standard Mode (Default)**: Generous-whitespace, vertical-scroll product-page experience guiding users naturally from Step 1 (multi-model selection) → Step 2 (operational mode) → Step 3 (3D recommended Mac showcase) → Step 4 (official Apple BTO customizer) → Step 5 (live price/memory/speed delta) → Step 6 (side-by-side comparison) → Step 7 (collapsible 3D Memory Space, Inference Flow, Pareto Landscape & calculation traces).
  - **Expert Mode**: High-density 3-pane hardware cockpit with readable typography (`>= 12px`), collapsible left/right side panels, and instant switching across `Mac 3D`, `Memory 3D`, `Inference Flow`, `Performance Landscape 3D`, and `2D Charts`.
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
- [Primary-Source Data Quality Audit Report](./docs/data-audit-report.md)
- [Adding Models, Macs & Benchmarks](./docs/extending-data.md)
- [Contributing Guide](./CONTRIBUTING.md)
- [Third-Party Notices](./THIRD_PARTY_NOTICES.md)

---

## License

Application source code is licensed under the [MIT License](./LICENSE).
Referenced third-party specifications, model cards, and open-weight models remain subject to their respective licenses (see [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)).
