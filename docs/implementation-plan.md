# Silicon Lab — Implementation Plan

## Milestones

### Phase 1: Foundation, Schemas & Curated Datasets
- Initialize Vite + React 19 + TypeScript (strict) + Tailwind CSS + ESLint + Vitest + Playwright workspace.
- Implement strict Zod schemas (`src/schemas/`) for SoCs, Mac families & BTO constraints, multi-category AI models, benchmark anchors, workload presets, and provenance metadata.
- Populate `public/data/*.json` using verified late-2026 Apple Silicon specifications (M1 through M6 / M5 Pro / M5 Max / M5 Ultra; current and discontinued Mac families with exact BTO rules and US/JP pricing) and 25 curated open-weight models across all 7 categories.
- Create `scripts/validate-data.ts` to verify schema conformance, referential integrity, BTO rule sanity, and anomaly bounds.

### Phase 2: Pure Simulation & Optimization Engine
- **Memory Engine** (`src/engine/memory/`): Exact separation of model weights (Dense vs MoE total params + quant overhead), architectural KV cache (GQA, MHA, DeepSeek MLA, VLM image tokens), category-specific activations & intermediate tensors (DiT/UNet/3D-VAE/T5-XXL/ViT), runtime overhead, Metal buffers, OS, resident apps, safety margin, and macOS `recommendedMaxWorkingSetSize` + optional `iogpu.wired_limit_mb`.
- **Performance Engine** (`src/engine/performance/`): Category-specialized estimators (Language/VLM, Image, Video, Music, Audio/Speech, Embedding/Reranking) prioritizing measured benchmarks -> interpolation -> calibrated Roofline models, outputting prediction ranges (`low`/`mid`/`high`), confidence tags (`measured`/`interpolated`/`estimated`/`unknown`), and full calculation traces.
- **Multi-Model Workload Engine** (`src/engine/workloads/`): Full support for `Sequential`, `Resident`, `Concurrent` (with bandwidth & compute contention modeling), and `Pipeline` (ordered stages with per-stage keep-loaded flags and end-to-end duration/peak memory timelines).
- **Compatibility Engine** (`src/engine/compatibility/`): 7-state verdict (`comfortable`, `runnable`, `tight`, `constrained`, `insufficient_memory`, `unsupported`, `unverified`) driven by user-inspectable thresholds.
- **Auto-Recommendation & Pareto Engine** (`src/engine/optimization/`): Valid BTO configuration enumeration, 3D Pareto frontier detection (Price × Workload Performance × Memory Headroom), and 7 distinct recommendation profiles with transparent bilingual rationale.

### Phase 3: 3D Silicon Workspace & 2D Analytical Charts
- Build lazy-loaded R3F 3D workspace with 4 synced modes:
  1. Procedural Mac Product Viewer (6 form factors + Exploded schematic view).
  2. Volumetric Unified Memory 3D visualization (per-model & per-component layers, GPU limit plane, overflow indicator).
  3. Conceptual Inference Flow 3D animation (SSD ↔ UMA ↔ SoC, multi-model operational mode topology).
  4. Interactive 3D Performance Landscape (Pareto scatter plot with workload selector).
- Build full-featured 2D interactive fallback workspace for WebGL-unavailable / lightweight environments.
- Build modular Apache ECharts panels (memory composition bar, pipeline timeline, comparison bar/radar, Pareto 2D plot).

### Phase 4: Application UI, Modes & User Experience
- **Left Pane (Workload Studio)**: Category browser, search, active workload stack, category-specific parameter editors, operational mode switcher, Pipeline stage ordering/retention toggles, OS/App memory & budget settings.
- **Center Pane (Silicon Workspace)**: 3D/2D canvas host, recommendation profile pills, interactive Mac BTO Customizer with real-time deltas and non-upgradeable BTO indicators.
- **Right Pane (Simulation Inspector)**: Price & delta, total memory & headroom, verdict badge, per-model prediction cards, bottleneck & rationale, calculation provenance drawer, add-to-compare.
- **4 Modes**: Build My Mac, Explore My Mac (including legacy Macs), Compare Macs (with upgrade impact & CSV export), Model Explorer.
- **UX Polish**: Dark/Light themes, Japanese/English i18n, JPY/USD switcher, LocalStorage persistence, URL sharing codec, JSON/CSV exports, interactive onboarding guide, 9 presets with rich initial default state, responsive mobile tab layout.

### Phase 5: Verification, CI/CD, Browser QA & Documentation
- Comprehensive Vitest unit test suite covering all engine modules, schemas, BTO integrity, and URL serialization.
- Playwright E2E suite testing multi-model workflows, all 4 operational modes, OOM & unverified model handling, BTO recalculation, URL restoration, mobile layout, JP/EN toggle, WebGL fallback, and subpath deployment.
- GitHub Actions workflows (`ci.yml`, `deploy.yml`, `data-refresh.yml`).
- Live browser verification with screenshots inspecting desktop/mobile, dark/light, 3D rendering, console errors, and interaction polish.
- Complete documentation (`README.md`, `CONTRIBUTING.md`, `THIRD_PARTY_NOTICES.md`, `LICENSE`, `docs/simulation-formulas.md`, `docs/data-sources.md`, `docs/extending-data.md`).
