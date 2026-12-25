# Third-Party Notices & Attributions

Silicon Lab's application source code is licensed under the **MIT License** (see [LICENSE](./LICENSE)).

Silicon Lab is an independent, unofficial open-source project and is **not** affiliated with, endorsed by, or sponsored by Apple Inc., Alibaba/Qwen, Google, Meta, DeepSeek, OpenAI, Microsoft, Black Forest Labs, Stability AI, Lightricks, Tencent, BAAI, ACE Studio, or any other hardware or model developer. All product names, trademarks, and registered trademarks are the property of their respective owners.

## Third-Party Open-Source Software Libraries

- **React & React DOM** — MIT License (Meta Platforms, Inc.)
- **Vite** — MIT License (Evan You & Vite Contributors)
- **TypeScript** — Apache-2.0 License (Microsoft)
- **Three.js** — MIT License (Mr.doob & Three.js Authors)
- **@react-three/fiber & @react-three/drei** — MIT License (Poimandres)
- **Apache ECharts** — Apache-2.0 License (Apache Software Foundation)
- **Tailwind CSS** — MIT License (Tailwind Labs)
- **Radix UI Primitives** — MIT License (WorkOS)
- **Framer Motion** — MIT License (Framer B.V.)
- **GSAP (GreenSock Animation Platform)** — GSAP Standard "No Charge" License (Webflow / GreenSock, https://gsap.com/standard-license/)
- **Mediabunny** — Mozilla Public License 2.0 (MPL-2.0) (Vanilagy, https://github.com/Vanilagy/mediabunny)
- **Zustand** — MIT License (Poimandres)
- **Zod** — MIT License (Colin McDonnell)
- **Lucide Icons** — ISC License (Lucide Contributors)
- **Vitest** — MIT License
- **Playwright** — Apache-2.0 License (Microsoft)

## Referenced External Specifications & Datasets

Factual hardware specifications, public pricing references, model architectural parameters (`config.json`), and community benchmark anchor points are cited with explicit `sourceUrl`, `sourceName`, `retrievedAt`, and `license` metadata inside `public/data/*.json`. Each referenced AI model's weights and model card remain subject to its own license (e.g., Apache-2.0, MIT, Gemma Terms of Use, Llama 3.3 Community License, FLUX.1-dev Non-Commercial License, CC-BY-NC-4.0, OpenRAIL++). Silicon Lab does not redistribute model weights or proprietary vendor media assets.

## Static Audio Assets Generated Offline During Development

All static audio files under `public/assets/audio/` were generated offline during development and mastered for browser-only static delivery (no runtime AI CLI tools or model weights are distributed). Full per-asset provenance is recorded in `public/assets/audio/manifest.json` and `docs/phase4-polish-and-audio.md`.

- **Original BGM (`public/assets/audio/bgm/*.mp3`)**: Generated with **ACE Music V1 Flash** (`ACE-Music/ACE-Music-V1-Flash`). Code licensed under Apache-2.0; weights under ACE Music Community License (individual audio outputs carry no provider rights claim or attribution mandate).
- **UI / Simulation / Cinematic SFX & Conceptual Fan Loops (`public/assets/audio/sfx/*.mp3`, `public/assets/audio/fan/*.mp3`)**: Generated with **Stable Audio 3 Small-SFX** (`stabilityai/stable-audio-3-optimized`). **Powered by Stability AI.** Model weights are governed by the Stability AI Community License Agreement (`This Stability AI Model is licensed under the Stability AI Community License, Copyright © Stability AI Ltd. All Rights Reserved`; non-commercial / open-source and < USD \$1M annual revenue); text encoder T5Gemma is provided under and subject to the Gemma Terms of Use found at `ai.google.dev/gemma/terms`. Outputs are not used to train or distill other foundation models.
- **Japanese Studio Narration (`public/assets/audio/narration/ja/*.mp3`)**: Synthesized with **Irodori-TTS-v5-Small** (`Aratako/Irodori-TTS-v5-Small` / `mlx-community/Irodori-TTS-v5-Small-MF-8bit`) using an original VoiceDesign synthetic narrator voice (not imitating any real person or celebrity) — **MIT License**.
