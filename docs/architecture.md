# Silicon Lab — System Architecture

> **Silicon Lab — Your Mac. Your AI. Your Possibilities.**
> An interactive, client-side Apple Silicon local AI hardware simulator and configuration analyzer.

## 1. Architectural Principles

1. **Zero Backend / 100% Static Execution**: All hardware configuration exploration, memory modeling, Roofline/benchmark performance simulation, Pareto optimization, and 3D visualization execute deterministically in the browser. Ready for GitHub Pages with dynamic base-path resolution.
2. **Strict Separation of Data, Engine, and Presentation**:
   - `public/data/*.json` holds all structured hardware, SoC, model, benchmark, and preset datasets with source provenance.
   - `src/schemas/*.ts` defines Zod schemas used both at runtime and in CI data-validation scripts.
   - `src/engine/` contains pure, deterministic TypeScript simulation modules with zero React/DOM dependencies.
   - `src/stores/` manages shared application state (Zustand) across all four modes, synchronized with `localStorage` and URL search/hash serialization.
   - `src/scene/` encapsulates lazy-loaded Three.js / React Three Fiber 3D visualizations with WebGL feature detection and complete 2D fallbacks.
3. **Scientific Honesty Over Cosmetic Precision**:
   - Every performance output carries an explicit confidence classification (`measured`, `interpolated`, `estimated`, `unknown`) and displays a realistic prediction range (`low`–`high`) rather than an unsupported point estimate.
   - Dense and MoE architectures are strictly separated (total parameters govern weight memory; active parameters govern bandwidth-limited decode speed).
   - macOS unified memory constraints—including `MTLDevice.recommendedMaxWorkingSetSize` and optional `iogpu.wired_limit_mb` tuning—are modeled explicitly; SSD swap is never treated as GPU RAM.
   - Models without verified Apple Silicon execution data are marked `unverified` with `unknown` performance rather than fabricated benchmarks.

## 2. Directory Layout

```text
mac-llm-simulator/
├── .github/workflows/
│   ├── ci.yml                  # Typecheck, lint, data validation, unit & E2E tests, build
│   ├── deploy.yml              # GitHub Pages build & deploy with automatic repo base path
│   └── data-refresh.yml        # Scheduled Hugging Face metadata check & schema validation PR workflow
├── public/
│   ├── data/
│   │   ├── metadata.json       # Dataset versions, retrieved timestamps, provenance index
│   │   ├── socs.json           # Apple Silicon SoC catalog (M1 through M6 / M5 Ultra)
│   │   ├── macs.json           # Official Mac models & valid BTO configuration matrices
│   │   ├── models.json         # 25 curated multi-category open-weight AI models
│   │   ├── benchmarks.json     # Cited Apple Silicon benchmark anchor points
│   │   └── presets.json        # 9 curated real-world multi-model workload presets
│   ├── favicon.svg
│   └── 404.html                # GitHub Pages SPA redirect helper
├── src/
│   ├── app/                    # Root shell, error boundaries, top navigation, modal hosts
│   ├── components/
│   │   ├── ui/                 # Accessible Radix-based UI primitives (Tailwind styled)
│   │   └── common/             # Provenance badges, confidence chips, unit formatters
│   ├── engine/
│   │   ├── memory/             # Weights, KV cache (GQA/MLA), activations, Metal GPU limit
│   │   ├── performance/        # Category-specific estimators (LLM/VLM, Image, Video, Music, Audio, Embed)
│   │   ├── compatibility/      # 7-state compatibility evaluator + configurable thresholds
│   │   ├── workloads/          # Sequential, Resident, Concurrent, Pipeline aggregators
│   │   ├── optimization/       # Valid BTO generator, Pareto frontier, 7 recommendation profiles
│   │   └── index.ts            # Unified simulation entry points
│   ├── features/
│   │   ├── workloads/          # Left pane: Workload Studio (multi-model selector, params, modes)
│   │   ├── configurator/       # Center bottom: Mac BTO Customizer & recommendation switcher
│   │   ├── simulation/         # Right pane: Simulation Inspector, breakdown, provenance drawer
│   │   ├── comparison/         # Compare Macs mode: side-by-side matrix, upgrade impact, CSV export
│   │   └── model-explorer/     # Model Explorer mode: catalog search, filters, architecture viewer
│   ├── scene/
│   │   ├── MacProductViewer.tsx       # Procedural 3D Macs + Exploded schematic view
│   │   ├── UnifiedMemoryScene.tsx     # Volumetric 3D unified memory pool & overflow indicator
│   │   ├── InferenceFlowScene.tsx     # Conceptual SSD -> UMA -> SoC / Pipeline flow animation
│   │   ├── PerformanceLandscape.tsx   # Interactive 3D Pareto scatter (Price x Perf x Headroom)
│   │   ├── SiliconWorkspace3D.tsx     # Lazy-loaded Canvas host with WebGL detection & 2D fallback
│   │   └── Fallback2DWorkspace.tsx    # Full-featured interactive SVG/CSS 2D visualization fallback
│   ├── charts/                 # Modular Apache ECharts visualizations
│   ├── schemas/                # Zod schemas & inferred TypeScript domain types
│   ├── stores/                 # Zustand store, URL codec, localStorage persistence
│   ├── i18n/                   # Complete Japanese (ja) & English (en) dictionaries
│   ├── hooks/                  # Media queries, WebGL detection, keyboard shortcuts, reduced motion
│   └── utils/                  # Unit conversion (GiB/GB), currency formatting (JPY/USD), CSV/JSON export
├── scripts/
│   ├── validate-data.ts        # Schema & referential integrity + anomaly checks for public/data
│   └── refresh-hf-metadata.ts  # Non-destructive Hugging Face public API metadata refresher
├── tests/
│   ├── unit/                   # Vitest unit tests (memory, perf, workloads, Pareto, URL codec, schemas)
│   └── e2e/                    # Playwright E2E tests across desktop, mobile, i18n, WebGL fallback, subpath
└── docs/                       # Architecture, simulation formulas, data sources, update guides
```

## 3. Data Flow & State Sharing

```mermaid
flowchart LR
    JSON["public/data/*.json"] --> Zod["Zod Validation & Data Store"]
    Zod --> State["Zustand Workspace Store"]
    URL["URL Query / Hash & LocalStorage"] <--> State
    State --> Engine["Pure Simulation Engine"]
    Engine --> BTO["BTO Config Generator & Pareto Optimizer"]
    Engine --> Inspector["Simulation Inspector & ECharts"]
    Engine --> Scene3D["Three.js / R3F 3D Workspace"]
    Engine --> Compare["Compare Macs Matrix & Upgrade Delta"]
```

## 4. Key Engineering Decisions

1. **Dynamic GitHub Pages Base Path & Hash/Query State**: Vite resolves `base` from `VITE_BASE_PATH` (automatically set to `/<repo-name>/` inside GitHub Actions from `github.event.repository.name`) while using query parameters for state sharing (`?s=<compressed-base64url>`) so page reloads on subpaths never 404 and shared URLs work seamlessly on both root and subpath deployments.
2. **Binary GiB vs Decimal GB**: DRAM / Unified Memory and tensor allocations are calculated in binary GiB (`1 GiB = 1024^3 bytes`, matching JEDEC memory capacities where "64 GB RAM" = 64 GiB), whereas SSD capacities and storage footprint comparisons use decimal GB/TB (`1 TB = 1000 GB`), with explicit unit labels throughout the UI.
3. **Procedural 3D Geometry**: All Mac chassis models and schematic internals are generated procedurally in Three.js using physically based materials (`MeshPhysicalMaterial` / `MeshStandardMaterial`), avoiding redistribution of any proprietary Apple CAD or photographic assets.
4. **Performance-First 3D Rendering**: Three.js bundles are code-split into a dedicated chunk via `React.lazy`, DPR is clamped (`[1, 1.75]`), `prefers-reduced-motion` pauses animations, off-tab rendering suspends via `IntersectionObserver`/Page Visibility, and a zero-WebGL interactive 2D mode guarantees 100% functional parity on low-power or headless environments.
