# Silicon Lab Phase 4 — Product Polish, Sound Design & Cinematic Video Engine

Phase 4 elevates Silicon Lab from a working interactive hardware simulator into a broadcast-grade **cinematic hardware experience and serverless video production studio**, verified through iterative contact-sheet and broadcast-loudness quality loops.

---

## 1. Creative Direction & Visual Upgrades

### 3D Hardware & Studio Lighting (`src/video/scene3dOffscreen.ts`, `src/scene/MacProductViewer.tsx`)
- **Offline Multi-Softbox PMREM Environment**: `OffscreenVideo3DStage` now bakes a procedural 5-light studio softbox environment via `THREE.PMREMGenerator` (broad overhead softbox, left cool-silver bevel strip, right fill strip, front chamfer kicker, rear rim separator) — zero external HDRI CDN dependencies, 100% static GitHub Pages safe.
- **Matte Obsidian Cyclorama Floor**: Low-reflectivity dark slate floor (`roughness: 0.86`, `envMapIntensity: 0.18`) focuses bright specular reflections exclusively onto the machined aluminum Mac silhouettes.
- **Sculpted Form-Factor Details**: Individual scissor-key keyboard rows, recessed keyboard well, Force Touch glass trackpad, thumb-scoop notch, cylindrical clutch hinge, camera notch, 4 rubber feet, side I/O ports (MagSafe, TB5, HDMI/SDXC on Pro), Mac Studio rear exhaust vent band, and a crisp procedural dark obsidian IDE display texture.
- **Authentic Translucent X-Ray & Thermal Internals**: Replaced solid opaque thermal tinting with translucent smoked-glass shells (`opacity: 0.15–0.26`) revealing the dark multi-layer PCB, glowing Apple Silicon die, LPDDR5X unified memory packages, NVMe NAND flash, copper heatpipes (or passive Air graphite spreader), spinning dual turbine blowers (strictly `0 RPM` on fanless Macs), and directional airflow ribbons.

### Agent Streaming & Telemetry Polish (`src/features/simulate/SyntaxStreamBox.tsx`, `RaceWorkspace.tsx`, `LiveSimulateWorkspace.tsx`)
- Added syntax-highlighted, auto-scrolling simulated coding-agent stream boxes with prior completed-step checkmark trails (`✓ [1/10]`..`✓ [3/10]`), syntax-colored TypeScript/shell/diff lines, and blinking live cursor `▌`.
- Added event-guided telemetry alert borders (highlighting RAM/Swap and Thermal cells only when Swap > 0, OOM, or Thermal Throttling occurs).

---

## 2. Offline Local-AI Audio Production & License Audit

All static audio assets under [`public/assets/audio/`](../public/assets/audio/) (total **3.6 MB** optimized MP3 across 23 files) were generated locally during development on an **Apple MacBook Air M5 (24 GB unified memory, 512 GB SSD)** running one Pure MLX tool sequentially at a time, then loudness-mastered via `ffmpeg` ([`scripts/master-phase4-audio.sh`](../scripts/master-phase4-audio.sh)). End users on GitHub Pages need zero CLI tools or API keys.

| Category | Tool (`~/.local/bin/`) | Model | Files | License & Redistribution Status |
| :--- | :--- | :--- | :---: | :--- |
| **Original BGM** | `ace-music` (Pure MLX) | `ACE-Music/ACE-Music-V1-Flash` (`lm-mlx-4bit + drafter + dit + decoder`) | 4 tracks (`hardware_race`, `cinematic_technology`, `scientific_ambient`, `minimal_electronic`) | Code: Apache-2.0; Weights: ACE Music Community License (outputs claim no provider rights; no attribution required) |
| **UI / Sim / Cinema SFX** | `sa3-sfx` (Pure MLX) | `stabilityai/stable-audio-3-optimized` (`dit_sm-sfx_f16 + same_s_decoder_f32 + t5gemma_f16`) | 10 cues (`ui_tap`, `sim_start`, `model_loaded`, `tool_tick`, `pressure_warn`, `oom_alert`, `task_complete`, `cine_reveal`, `cine_whoosh`, `cine_verdict`) | Stability AI Community License (non-commercial / open-source & <\$1M revenue; outputs owned by licensee; `Powered by Stability AI` + Gemma Terms of Use notice included in `THIRD_PARTY_NOTICES.md`) |
| **Cooling Fan Loops** | `sa3-sfx` (Pure MLX) | `stabilityai/stable-audio-3-optimized` | 2 seamless crossfaded 5.0s loops (`fan_low_loop`, `fan_high_loop`) | Stability AI Community License (conceptual airflow textures — explicitly marked not real hardware recordings) |
| **JA Studio Narration** | `irodori-tts-cli` (Pure MLX) | `mlx-community/Irodori-TTS-v5-Small-8bit` (ref) + `Irodori-TTS-v5-Small-MF-8bit` (batch) | 7 cues (`intro`, `start`, `loaded`, `pressure`, `thermal`, `finish`, `disclaimer`) | **MIT License** (original synthetic VoiceDesign studio narrator; no real person imitated) |

Full per-file seeds, prompts, and mastering filters are recorded in [`public/assets/audio/manifest.json`](../public/assets/audio/manifest.json) and reproducible via [`scripts/audio-presets/`](../scripts/audio-presets/).

---

## 3. Unified Broadcast Audio Engine (`src/audio/`)

- **7-Channel Bus Architecture**: `Master` (with `DynamicsCompressorNode` broadcast soft limiter preventing digital clipping), `BGM`, `Narration`, `UI SFX`, `Cinematic SFX`, `Fan`, and `Ambient`.
- **Automatic Ducking**: BGM smoothly attenuates (`-9 dB`) whenever Japanese narration speaks and softens (`-4.7 dB`) during the `Inside the Machine` cooling showcase so stereo fan differences remain clearly audible.
- **Hybrid Dual-Layer Fan Synthesis**: Smoothly crossfades `fan_low_loop.mp3` and `fan_high_loop.mp3` with RPM-driven `playbackRate` and lowpass airflow shaping — zero harsh raw white noise, L/R stereo panned (`±0.72`) in Race Mode, and strictly **0.0 gain (complete silence)** on fanless Macs.
- **On-Demand GitHub Pages Subpath Loading**: [`src/audio/assetLoader.ts`](../src/audio/assetLoader.ts) resolves assets via `import.meta.env.BASE_URL` and caches raw `ArrayBuffer`s across live `AudioContext` and export `OfflineAudioContext` with automatic procedural fallback if offline/unavailable.

---

## 4. 9-Scene Cinematic Hardware Race & Quality Audit Loop

The flagship **Hardware Race** template (`src/video/director.ts`, `src/video/frameCompositor.ts`) now directs 9 distinct choreographed scenes with storyboard-driven GSAP camera moves:
1. **Opening** (`product_reveal`) → 2. **Contenders** (`contenders_orbit` + animated bandwidth bars) → 3. **Locked Workload** (`workload_dolly` + 4 structured spec tiles) → 4. **Synchronized Launch** (`start_lock` `SYNC 3-2-1 → LAUNCH t=0.0s`) → 5. **Live Execution Race** (`race_side_by_side` + syntax-colored live agent stream & cursor) → 6. **Inside the Machine** (`xray_flythrough` / `thermal_closeup` auto-selected by real events: `memory`, `thermal`, `airflow`, or `bandwidth`) → 7. **Finish Line** (`finish_punch` highlighting winner while trailing Mac continues) → 8. **Final Result** (`verdict_sweep` + bold smartphone-legible `3.55× FASTER` emerald banner & animated bars) → 9. **Outro** (`outro_pull` + canonical public URL & permanent `SIMULATED PERFORMANCE` disclosure).

### Iterative Quality Loop Results (Before Phase 3 → After Phase 4 Iteration 1 → Iteration 2)
- **Before (Phase 3 Baseline)**: `mean_volume: -49.9 dB`, `max_volume: -19.2 dB` (near-silent procedural noise), flat grey matte 3D boxes, royal-blue MacBook screen, static camera angle, `127.0.0.1:4173/` leaked into Outro, no hero speedup banner.
- **Phase 4 Iteration 1 Audit Findings**: Contact sheets + full 30s audio listening caught (1) bright studio floor reflecting white overhead softbox and washing out Verdict banner contrast, (2) final `disclaimer.mp3` clipping its last word at `30.0s`, (3) X-Ray shell opacity too opaque (`0.22`) over Mac Studio internals, and (4) slight MacBook Air left-edge trim in `9:16` intro pan.
- **Phase 4 Iteration 2 Verification (Final)**:
  - **16:9 Flagship MP4** (`1920×1080`, `30/1 fps`, `900 frames`, `30.04s`, `H.264 + AAC 48kHz 2ch`, `23.86 MB`, rendered in `75.8s` client-side): `mean_volume: -19.1 dB`, `max_volume: -0.9 dBFS` (**zero clipping**), `LRA: 8.5 LU`, complete unclipped closing disclaimer narration, razor-sharp obsidian contrast across all 12 contact-sheet frames.
  - **9:16 Vertical Shorts MP4** (`720×1280`, `30/1 fps`, `900 frames`, `30.04s`, `H.264 + AAC 48kHz 2ch`, `10.70 MB`, rendered in `50.5s` client-side): Identical broadcast audio metrics (`-19.1 dB` mean, `-0.9 dBFS` peak), both Macs cleanly framed inside vertical margins, SNS safe zones preserved.
