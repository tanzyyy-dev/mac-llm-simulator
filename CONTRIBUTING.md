# Contributing to Silicon Lab

Thank you for contributing to **Silicon Lab**! We welcome verified Apple Silicon benchmark measurements, new open-weight model entries, updated official Mac BTO pricing/configurations, simulation physics refinements, and UI/3D improvements.

## Core Standards

1. **Scientific Honesty**:
   - Never fabricate benchmark numbers or claim `measured` confidence without a public, verifiable `sourceUrl` and measurement methodology.
   - Never invent non-existent Apple BTO combinations (e.g., invalid SoC + unified memory pairs).
   - Mark models lacking verified Apple Silicon runtimes/benchmarks as `appleSiliconStatus: "unverified"`.
2. **Strict Separation of Data & Code**:
   - All hardware, model, benchmark, and preset entries belong in `public/data/*.json`, validated by `src/schemas/*.ts`.
   - All simulation logic belongs in pure functions under `src/engine/` with Vitest unit tests.
3. **Copyright & Licensing Hygiene**:
   - Never commit proprietary Apple images, CAD/USDZ files, or non-redistributable datasets.
   - Always include accurate `sourceUrl`, `retrievedAt`, and `license` fields in `provenance`.

## Local Development Workflow

```bash
pnpm install
pnpm dev                # Start local Vite dev server
pnpm run validate:data  # Validate public/data/*.json against Zod & physical bounds
pnpm run typecheck      # Strict TypeScript checking (tsc -b)
pnpm run lint           # ESLint
pnpm run test           # Vitest unit tests
pnpm run build          # Production build
pnpm run test:e2e       # Playwright end-to-end tests
```

Run `pnpm run check` before opening a Pull Request to confirm every static check, unit test, and production build passes cleanly.

## Adding Models, Macs, or Benchmarks

See [docs/extending-data.md](./docs/extending-data.md) for step-by-step templates and validation rules.
