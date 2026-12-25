# Silicon Lab Phase 3 — Live Simulation, Race Mode & Serverless Video Studio

This document describes the architecture, mathematical models, scientific honesty boundaries, browser video synthesis pipeline, and extension guides introduced in **Silicon Lab Phase 3**.

> **Important Scientific Disclosure**: All live telemetry curves, streaming text outputs, thermal/fan behaviors, procedural acoustic fan synthesis, and exported comparison videos are **client-side simulations** derived from public hardware specifications, existing performance/memory estimation models, and simplified conceptual physics — **not real physical benchmark measurements or real audio recordings**.

---

## 1. Live Simulation Architecture

Live Simulation transforms Silicon Lab's static per-configuration analyzer (`src/engine/`) into a **deterministic, time-indexed virtual hardware engine** (`src/sim/`).

Key modules:
- [`src/sim/types.ts`](../src/sim/types.ts): Core types (`SimulationConfig`, `SimulationTimeline`, `TelemetrySnapshot`, `SimulationEvent`, `AgentStepDefinition`, `RaceSimulationResult`).
- [`src/sim/prng.ts`](../src/sim/prng.ts): Seeded `mulberry32` deterministic PRNG (zero `Math.random()`).
- [`src/sim/scenarios.ts`](../src/sim/scenarios.ts): Predefined reproducible scenarios (`coding_agent`, `llm_chat`, `memory_stress`, `multimodal_pipeline`) with explicit separation between **LLM inference phases** and **CPU/SSD tool execution steps**, plus JA/EN token-density-aware text slicing (`sliceStreamedTextByTokens`).
- [`src/sim/physics.ts`](../src/sim/physics.ts): Conceptual 2-node thermal RC model, active/fanless fan RPM curves, unified memory pressure / SSD swap / Metal OOM evaluator, and estimated power/battery envelopes.
- [`src/sim/timelineEngine.ts`](../src/sim/timelineEngine.ts): Pure functional builders `buildSimulationTimeline(...)`, `buildRaceSimulation(...)`, and O(log N) timeline query `getStateAtTime(timeline, t)`.
- [`src/sim/racePresets.ts`](../src/sim/racePresets.ts): 8 curated dual-Mac race presets strictly validated against official Apple BTO configurations.
- [`src/features/simulate/LiveSimulateWorkspace.tsx`](../src/features/simulate/LiveSimulateWorkspace.tsx): Live playback controls (`Play / Pause / Resume / Stop / Reset / Seek`, `0.5×`–`60×` time scales), 6 interactive 3D hardware views, hardware telemetry monitors, Coding Agent diff/terminal stream, and multimodal procedural visualizers (`MultimodalPreviewCanvas.tsx`).

---

## 2. `SimulationTimeline` Specification

`SimulationTimeline` is the **single source of truth** shared by:
1. **Live Simulation (`Simulate`)**
2. **Dual-Mac Synchronized Race (`Race`)**
3. **Serverless Video Studio Preview & Frame-by-Frame Exporter (`Create`)**
4. **Live Web Audio & Offline Video Soundtrack Synthesis (`src/audio/acousticEngine.ts`)**

### Core Fields
- **Identity & Provenance**: `machineId`, `config`, `macFamily`, `soc`, `operationalMode`, `scenarioId`, `dataVersion`, `seed`.
- **Duration & Snapshots**:
  - `totalDurationSec`: Total simulated execution duration (or timestamp of OOM failure).
  - `sampleIntervalSec`: Adaptive sampling step (`0.1s`–`1.0s` depending on total length) to keep memory bounded even on long endurance simulations.
  - `snapshots: TelemetrySnapshot[]`: Time-ordered state records containing `timestampSec`, `phase`, `tokensGenerated`, `contextTokens`, `taskProgress`, `memoryUsageGiB`, `memoryBreakdown`, `memoryPressure`, `swapUsageGiB`, `swapReadBytes`, `swapWriteBytes`, `cpuUtilization`, `gpuUtilization`, `memoryBandwidthUsageGBs`, `temperatureC`, `fanRpm`, `fanDutyPct`, `powerWatts`, `energyWh`, `batteryLevelPct`, `status`, `confidence`, and `activeStepIndex`.
  - Unknown metrics (e.g., `batteryLevelPct` on desktop Macs, `currentDecodeTokSec` during tool steps or unverified models) are stored explicitly as `null` — never replaced with fabricated values.
- **Event Log**: `events: SimulationEvent[]` capturing discrete milestones (`model_load_start`, `model_load_complete`, `first_token`, `step_start`, `tool_exec`, `memory_pressure`, `swap_active`, `fan_ramp`, `thermal_throttle`, `oom_failed`, `task_complete`).

### Random Access API (`getStateAtTime`)
```ts
const snapshot: TelemetrySnapshot = getStateAtTime(timeline, timestampSec);
```
Uses binary search (O(log N)) over `timeline.snapshots` and linearly interpolates continuous telemetry scalars (`tokensGenerated`, `contextTokens`, `memoryUsageGiB`, `temperatureC`, `fanRpm`, `powerWatts`, `energyWh`, `taskProgress`, etc.) while keeping discrete enum states (`phase`, `memoryPressure`, `status`, `activeStepIndex`) strictly faithful to the active interval.

---

## 3. Simulation Time Management & Determinism

- **Wall-Clock Decoupling**: UI animation loops (`requestAnimationFrame`) and `setInterval` never own simulation physics. The UI advances a virtual playhead `simTimeSec += dtWall * playbackSpeed` and queries `getStateAtTime(timeline, simTimeSec)`.
- **Playback Speed Invariance**: Changing playback speed (`0.5×`, `1×`, `2×`, `5×`, `10×`, `60×`) or scrubbing/seeking does **not** alter `SimulationTimeline`, `totalDurationSec`, token counts, thermal history, or final outcomes.
- **Reproducibility**: Given identical `HardwareConfig`, `WorkloadConfig`, `dataVersion`, and `seed`, `buildSimulationTimeline` produces byte-identical snapshots and event logs.
- **Virtual Reconfiguration Policy**: Changing Mac configuration during Live Simulation clearly behaves as switching the virtual machine under test, with an explicit toggle to either reset to `t = 0` or clamp/continue at the current simulation timestamp.

---

## 4. Conceptual Thermal Model (`src/sim/physics.ts`)

Thermal dynamics are modeled using a **2-node lumped RC thermal network** (SoC Die node + Chassis/Heatsink node) advanced with fixed sub-steps (`dt = 0.25s`):

1. **Heat Input ($P_{\text{heat}}$)**: Derived from active SoC TDP class scaled by instantaneous GPU utilization, CPU utilization, and active memory-bandwidth load.
2. **Die-to-Chassis Conduction**:
   $$C_{\text{die}} \frac{dT_{\text{die}}}{dt} = P_{\text{heat}} - \frac{T_{\text{die}} - T_{\text{chassis}}}{R_{\text{die-chassis}}}$$
3. **Chassis-to-Ambient Dissipation**:
   $$C_{\text{chassis}} \frac{dT_{\text{chassis}}}{dt} = \frac{T_{\text{die}} - T_{\text{chassis}}}{R_{\text{die-chassis}}} - \frac{T_{\text{chassis}} - T_{\text{ambient}}}{R_{\text{chassis-ambient}}(u_{\text{fan}})}$$
   - **Active Cooling (MacBook Pro, Mac Studio, Mac mini, iMac, Mac Pro)**: Effective thermal resistance decreases dynamically as fan duty rises.
   - **Passive Cooling (MacBook Air)**: Fan duty is strictly `0%` (`0 RPM`). Larger chassis heat capacity absorbs short bursts cleanly; sustained multi-loop workloads gradually raise chassis temperature and may engage conceptual thermal throttling only when die temperature approaches the throttling threshold (`~92°C`–`98°C`).
4. **Calibration & Honesty**:
   - The thermal model explicitly does **not** assume fanless Macs suffer a fixed arbitrary slowdown on short tasks.
   - Each form factor's thermal parameters are encapsulated in `THERMAL_PROFILES` so empirical calibration measurements can be plugged in per Mac family.
   - All temperature, RPM, and wattage readouts carry the `Conceptual` label and disclaimer.

---

## 5. Procedural Acoustic & Fan Simulation (`src/audio/acousticEngine.ts`)

- **Live Playback (`LiveAcousticController`)**:
  - Uses browser-native **Web Audio API** (`AudioContext`, filtered noise buffer, resonant `BiquadFilterNode` bandpass + lowpass wind-rush stages, `StereoPannerNode`, master `GainNode`).
  - **Muted by default** on page load; requires explicit user interaction to unmute, with instant mute and volume slider.
  - **Fanless Guarantee**: Macs with `hasFan === false` (e.g., MacBook Air) strictly maintain `0 RPM` and `0.0` audio gain (complete silence).
  - **Stereo Race Separation**: In Race Mode, Mac A is panned left (`-0.75`) and Mac B is panned right (`+0.75`), allowing users to hear active cooling spin-up differences directly.
- **Offline Video Soundtrack (`renderOfflineSoundtrack`)**:
  - Uses `OfflineAudioContext(2, Math.ceil(durationSec * 48000), 48000)` to synthesize a frame-accurate stereo `AudioBuffer` aligned to the exact video duration and `mapVideoTimeToSimTime(videoSec)` mapping.
  - Combines stereo conceptual fan audio, discrete UI/milestone SFX (model load chime, TTFT tick, swap warning pulse, task completion chord, OOM alert), and optional subtle ambient BGM.
  - Explicitly labeled as **procedural conceptual synthesis — not real hardware recordings or calibrated dBA values**.

---

## 6. Memory Pressure, SSD Swap & Honest Metal OOM

Unified memory evolves over simulation time across explicit buckets:
`macOS + Resident Apps + Model Weights + Growing KV Cache + Activations/Intermediate Tensors + Runtime/Metal Overhead`.

- **Memory Pressure Tiers**: `nominal` → `elevated` → `warning` → `critical` → `oom`.
- **Compression & Host Pageout / Swap**: When total working set approaches physical RAM, macOS memory compression and host-side SSD swap (`swapUsageGiB`, `swapReadBytes`, `swapWriteBytes`) can absorb modest host pressure at a heavy throughput penalty.
- **Hard Metal GPU Limit & Honest OOM**:
  - Apple Silicon Metal allocations are bounded by `MTLDevice.recommendedMaxWorkingSetSize` (unless the user explicitly opts into `iogpu.wired_limit_mb` override in simulation settings).
  - **Silicon Lab never assumes SSD swap can substitute for GPU VRAM indefinitely.** When required GPU buffers exceed safe Metal limits or swap overrun breaches stability bounds, the simulation terminates honestly in phase `oom_failed` (`completedNormally = false`), records an `oom_failed` event, and displays the exact failure reason instead of faking task completion.

---

## 7. Distinction Between `Measured`, `Interpolated`, `Estimated`, `Conceptual`, and `Unknown`

| Confidence Tier | Meaning | Used for Purchase Recommendations? |
| :--- | :--- | :---: |
| **Measured** | Direct primary-source or verified benchmark anchor matching SoC, model, quantization, and backend | Yes |
| **Interpolated** | Scaled from verified measured anchor(s) across adjacent bandwidth / architecture parameters | Yes |
| **Estimated** | Roofline / bandwidth + compute analytical model derived from verified SoC & model specs | Yes (with explicit range) |
| **Conceptual** | Educational / physics-inspired visual & acoustic model (RC thermal die temperature, fan RPM curve, procedural fan sound, transient power waveforms) | **Never** |
| **Unknown** | Unverified model/backend compatibility or missing hardware parameters | Displayed honestly as Unknown/Unverified |

---

## 8. Race Mode Design (`src/features/race/RaceWorkspace.tsx`)

- **Single Shared Clock**: Both Mac A and Mac B advance from `t = 0.0s` simultaneously via `buildRaceSimulation(...)`.
- **Locked Equal Conditions**: Model list, quantization, inference backend, prompt/output token counts, scenario, and ambient temperature are shared identically across both contenders (and displayed prominently in the comparison banner).
- **Full Completion Semantics**: When the faster Mac completes (e.g., Mac Studio at `17.4s`), its timeline continues recording post-completion cooldown telemetry while the slower Mac keeps running to completion (e.g., MacBook Air at `61.7s`), or until OOM failure.
- **8 Verified Official BTO Presets (`src/sim/racePresets.ts`)**:
  1. `local-coding-agent-race`: MacBook Air 13" M5 (24GB/512GB) vs Mac Studio M5 Max (64GB/1TB) — Default landing scenario
  2. `air-vs-mbp-cooling`: Fanless MacBook Air M5 vs Active-cooled MacBook Pro 14" M5 Pro
  3. `memory-stress-24-vs-64`: 24GB vs 64GB Context Stress (`8K → 64K`) demonstrating Swap & OOM
  4. `ram-tier-24-vs-32`: Same SoC, 24GB vs 32GB comparison
  5. `ram-tier-32-vs-64`: 32GB vs 64GB comparison
  6. `same-ram-different-soc`: 32GB M5 vs 32GB M5 Pro bandwidth comparison
  7. `budget-vs-performance`: Mac mini M4 24GB vs Mac Studio M5 Max 128GB
  8. `multimodal-studio-race`: MacBook Pro 16" M5 Max 64GB vs Mac Studio M5 Ultra 192GB

---

## 9. Serverless Video Rendering Pipeline (`src/video/`)

Video Studio generates downloadable video files **100% inside the browser** without servers, external cloud APIs, FFmpeg binaries, or COOP/COEP headers.

### Frame-by-Frame Deterministic Pipeline
1. **Storyboard Directing (`src/video/director.ts`)**: Generates scene segments (`intro`, `specs`, `workload`, `live_exec`, `telemetry`, `verdict`, `outro`) tailored to the selected template (`hardware_race`, `memory_stress`, `thermal_endurance`, `local_ai_agent`, `cinematic_comparison`), auto-extracts high-signal milestones (model load, TTFT, swap, OOM, task finish), and computes a **single uniform `timeScaleFactor`** applied identically to both compared Macs.
2. **Offscreen 3D Stage (`src/video/scene3dOffscreen.ts`)**: Standalone `THREE.WebGLRenderer` paired with a paused **GSAP** camera timeline (`gsapTimeline.time(videoSec)`). Supports 1:1 undistorted perspective framing for `16:9`, `9:16`, and `1:1`.
3. **Broadcast Compositor (`src/video/frameCompositor.ts`)**: Pure deterministic Canvas2D renderer layering the 3D hardware render, glass telemetry cards, live streaming text/code, stacked memory bars, sparklines, event callout badges, and permanent `SIMULATED PERFORMANCE · NOT A REAL BENCHMARK` disclosures. Vertical `9:16` uses a bespoke stacked layout with right-edge and bottom SNS safe zones (never cropped `16:9`).
4. **Offline Audio Synthesis (`src/audio/acousticEngine.ts`)**: Pre-renders a stereo 48kHz `AudioBuffer` matching exact video duration.
5. **Sequential Encoding & Muxing (`src/video/exporter.ts`)**:
   - **Primary Engine**: **Mediabunny (`1.66.8`) + WebCodecs (`VideoEncoder` / `AudioEncoder`)**.
   - **Fallback Engine**: When WebCodecs is unavailable, falls back automatically to `HTMLCanvasElement.captureStream(fps)` + `MediaRecorder` with synthesized Web Audio `MediaStreamAudioDestinationNode` audio tracks, explicitly warning the user that real-time capture may drop frames on slower devices.

---

## 10. How Mediabunny Is Used

Silicon Lab uses [`mediabunny`](https://mediabunny.dev/) (`1.66.8`, MPL-2.0) directly in [`src/video/capabilities.ts`](../src/video/capabilities.ts) and [`src/video/exporter.ts`](../src/video/exporter.ts):

- **Runtime Capability Detection**: Uses `getFirstEncodableVideoCodec(...)`, `getFirstEncodableAudioCodec(...)`, and `canEncodeVideo(...)` to probe exact browser support for MP4 (`avc` / `aac`) and WebM (`vp9` / `opus`), disabling unsupported container/resolution options in the UI rather than allowing broken exports.
- **Container & Source Wiring**:
  - `Output` + `BufferTarget` + `Mp4OutputFormat({ fastStart: 'in-memory' })` (or `WebMOutputFormat`).
  - `CanvasSource(compositeCanvas, { codec, quality, keyFrameInterval: 2 })` for sequential frame encoding with WebCodecs backpressure (`await videoSource.add(videoSec, frameDurationSec, ...)`).
  - `AudioBufferSource({ codec: audioCodec, quality: new Quality('high') })` fed concurrently right after `await output.start()` alongside the frame loop so Mediabunny's interleaved muxer never stalls on multi-track timestamp alignment.
- **Resource & Memory Hygiene**:
  - Frames are streamed sequentially and immediately discarded/closed inside Mediabunny (`VideoFrame` never accumulates in memory).
  - Cancellation (`AbortController`) calls `await output.cancel()`, disposes Three.js geometries/materials/WebGL context (`forceContextLoss()`), clears temporary canvases, and revokes old `URL.createObjectURL` blobs cleanly.

---

## 11. Browser Compatibility & Export Constraints

| Browser / Environment | Video Export Engine | Typical Output | Notes |
| :--- | :--- | :--- | :--- |
| **Safari 18+ / Chrome / Edge on Apple Silicon macOS** | Mediabunny + WebCodecs (Hardware VideoToolbox) | `MP4 (H.264 + AAC 48kHz)` or `WebM (VP9 + Opus)` | Fast hardware-accelerated 1080p30/60 export (~37s for 1080p30 30s with 3D). |
| **Desktop Chromium (Linux / Windows / Headless)** | Mediabunny + WebCodecs | `MP4 (H.264 + AAC)` or `WebM` | Software WebGL/encoder may take longer at 1080p/4K. |
| **Browsers without WebCodecs** | `Canvas.captureStream` + `MediaRecorder` + Web Audio stream | `WebM` / `MP4` (real-time) | Frame rate depends on live rendering speed; clearly disclosed in UI. |
| **WebGL Disabled / Unavailable** | Canvas2D Compositor + Mediabunny / MediaRecorder | Clean 2D telemetry video without 3D layer | Simulation, Race, and Video Studio remain fully usable. |

- **Resolution & Dimensions**: Output width/height are automatically enforced to even integers (`resolveVideoDimensions`) for H.264 YUV420 compatibility. `1440p` and `4K` are gated dynamically via `canEncodeVideo` so browsers that cap H.264 level/macroblocks never fail mid-render.
- **GitHub Pages Safe**: Zero `SharedArrayBuffer` / COOP / COEP header requirements; works seamlessly on static subpath hosts (`/mac-llm-simulator/`).

---

## 12. Licenses

- **Silicon Lab Application Code**: [MIT License](../LICENSE)
- **Mediabunny (`1.66.8`)**: Mozilla Public License 2.0 (`MPL-2.0`) — https://github.com/Vanilagy/mediabunny
- **GSAP (`3.15.1`)**: GSAP Standard "No Charge" License — https://gsap.com/standard-license/
- See [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) for the complete list of library and model attributions.

---

## 13. How to Add a New Simulation Scenario

1. Add the new scenario ID to `SimulationScenarioId` in [`src/sim/types.ts`](../src/sim/types.ts).
2. Define its ordered steps (`AgentStepDefinition[]`) in [`src/sim/scenarios.ts`](../src/sim/scenarios.ts):
   - Mark non-LLM operations (e.g., repo scanning, test execution, file writes, ffmpeg/build commands) with `isToolStep: true`, realistic `toolDurationSec`, and `terminalLines` / `codeDiff` so total runtime is **not** falsely determined solely by LLM `tok/s`.
   - Provide both Japanese (`streamTextJa`) and English (`streamTextEn`) sample response strings (marked explicitly as simulated sample outputs).
3. Add localized scenario labels to [`src/i18n/translations.ts`](../src/i18n/translations.ts) and register the option in `LiveSimulateWorkspace.tsx` and `RaceWorkspace.tsx`.
4. Add a determinism and timing sanity test in [`tests/unit/phase3-simulation.test.ts`](../tests/unit/phase3-simulation.test.ts).

---

## 14. How to Add a New Video Template

1. Register the template ID in `VideoTemplateId` in [`src/video/types.ts`](../src/video/types.ts) and add localized title/description metadata to `VIDEO_TEMPLATES` in [`src/video/director.ts`](../src/video/director.ts).
2. Define its segment blueprint (proportions across `intro`, `specs`, `workload`, `live_exec`, `telemetry`, `verdict`, `outro`) inside `buildVideoStoryboard(...)` in [`src/video/director.ts`](../src/video/director.ts).
3. If the template requires a custom layout or visualization pass, extend `renderCompositeVideoFrame(...)` in [`src/video/frameCompositor.ts`](../src/video/frameCompositor.ts) — ensuring:
   - Native layouts for `16:9`, `9:16` (preserving right/bottom SNS safe zones), and `1:1`.
   - Uniform `timeScaleFactor` across compared machines.
   - Permanent `SIMULATED PERFORMANCE · NOT A REAL BENCHMARK` disclosure, model/quantization metadata, and data version stamp.
4. Add unit coverage in [`tests/unit/phase3-simulation.test.ts`](../tests/unit/phase3-simulation.test.ts) and verify exported playback with `ffprobe` / Playwright.
