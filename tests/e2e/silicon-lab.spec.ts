import { expect, test } from '@playwright/test';

test.describe('Silicon Lab — Phase 3 Full Interactive Simulation, Race & Video Studio E2E', () => {
  test('launches immediately into Local Coding Agent Race, runs synchronized simulation, and toggles stereo fan audio', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('./');
    await expect(page.getByTestId('race-workspace')).toBeVisible();
    await expect(page.getByTestId('race-lane-a')).toBeVisible();
    await expect(page.getByTestId('race-lane-b')).toBeVisible();
    await expect(page.getByTestId('race-speedup-badge')).toBeVisible();

    // Start race at 10x speed and toggle stereo fan audio ON *mid-playback* to verify zero hang/freeze!
    await page.getByTestId('race-speed-10').click();
    await page.getByTestId('race-play-btn').click();
    await page.waitForTimeout(350);

    // Toggle stereo fan audio ON while actively playing (previously triggered infinite Map hot-swap loop!)
    await page.getByTestId('race-audio-toggle').click();
    await expect(page.getByTestId('race-audio-toggle')).toContainText(/ON/);
    await page.waitForTimeout(700);

    // Toggle audio back OFF & pause — UI must remain completely responsive
    await page.getByTestId('race-audio-toggle').click();
    await expect(page.getByTestId('race-audio-toggle')).not.toContainText(/ON/);
    await page.getByTestId('race-play-btn').click(); // Pause

    // Switch to Memory Stress preset & verify honest OOM / stress handling
    await page.getByTestId('race-preset-select').selectOption('memory-stress-24-vs-64');
    await expect(page.getByTestId('race-lane-a')).toBeVisible();

    expect(errors.filter((e) => !e.includes('WebGL'))).toEqual([]);
  });

  test('runs Live Simulate mode with all 6 3D views, seek scrubbing, and speed controls', async ({ page }) => {
    await page.goto('./');
    await page.getByTestId('nav-mode-simulate').click();
    await expect(page.getByTestId('simulate-workspace')).toBeVisible();

    // Switch across all 6 hardware 3D views
    for (const v of ['xray', 'thermal', 'airflow', 'memory', 'flow', 'product']) {
      await page.getByTestId(`sim-3d-view-${v}`).click();
    }

    // Play briefly at 10x, toggle audio ON mid-playback, verify responsive UI, then stop
    await page.getByTestId('sim-speed-10').click();
    await page.getByTestId('sim-play-btn').click();
    await page.waitForTimeout(300);
    await page.getByTestId('sim-audio-toggle').click();
    await expect(page.getByTestId('sim-audio-toggle')).toContainText(/ON/);
    await page.waitForTimeout(450);
    await page.getByTestId('sim-audio-toggle').click();
    await page.getByTestId('sim-stop-btn').click();
  });

  test('opens Video Studio, switches templates & aspect ratios, and actually renders a playable video in browser', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('./');
    await page.getByTestId('race-to-video-btn').click();
    await expect(page.getByTestId('video-studio-workspace')).toBeVisible();
    await expect(page.getByTestId('video-preview-canvas')).toBeVisible();

    // Switch aspect ratio 9:16 -> 1:1 -> 16:9 and template
    await page.getByTestId('video-aspect-9x16').click();
    await page.getByTestId('video-aspect-1x1').click();
    await page.getByTestId('video-aspect-16x9').click();
    await page.getByTestId('video-template-memory_stress').click();
    await page.getByTestId('video-template-hardware_race').click();

    // Configure fast 720p 15s test export for E2E verification (still real Mediabunny WebCodecs encoding!)
    await page.getByTestId('video-resolution-select').selectOption('720p');
    await page.getByTestId('video-duration-select').selectOption('15');

    // Trigger real video export & wait for playable <video> output
    await page.getByTestId('video-export-btn').click();
    await expect(page.getByTestId('video-export-result')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('video-download-btn')).toBeVisible();

    const videoMeta = await page.evaluate(async () => {
      const vid = document.querySelector('[data-testid="exported-video-player"]') as HTMLVideoElement | null;
      if (!vid) return null;
      if (vid.readyState < 1) {
        await new Promise<void>((res) => {
          vid.addEventListener('loadedmetadata', () => res(), { once: true });
          setTimeout(res, 5000);
        });
      }
      return {
        src: vid.src,
        width: vid.videoWidth,
        height: vid.videoHeight,
        duration: vid.duration,
      };
    });

    expect(videoMeta).not.toBeNull();
    expect(videoMeta!.src).toContain('blob:');
    expect(videoMeta!.width).toBe(1280);
    expect(videoMeta!.height).toBe(720);
    expect(videoMeta!.duration).toBeGreaterThan(14.0);
    expect(videoMeta!.duration).toBeLessThan(16.0);
  });

  test('preserves Build (Standard/Expert), multi-model OOM/Unverified, Compare, Explore, Models, JA/EN, URL share', async ({ page }) => {
    await page.goto('./');
    await page.getByTestId('nav-mode-build').click();
    await expect(page.getByTestId('standard-workspace')).toBeVisible();

    // Add Image & Unverified models and trigger OOM on 16GB Air
    await page.getByTestId('add-model-flux-1-schnell').click();
    await expect(page.getByTestId('active-model-flux-1-schnell')).toBeVisible();

    await page.getByTestId('add-model-hunyuan-video-13b').click();
    await expect(page.getByTestId('active-model-hunyuan-video-13b')).toContainText(/未検証|Unverified/);

    await page.getByTestId('bto-mac-macbook-air-13-m5').click();
    await page.getByTestId('select-mem-16').click();
    await expect(page.getByText(/メモリ不足|Insufficient Memory/).first()).toBeVisible();

    // Switch Standard -> Expert -> collapsible panes
    await page.getByTestId('ui-mode-expert').click();
    await page.getByTestId('collapse-left-pane').click();
    await page.getByTestId('collapse-left-pane').click();
    await page.getByTestId('ui-mode-standard').click();

    // Toggle locale/currency/theme + URL Share roundtrip
    await page.getByTestId('preset-pill-private-rag').click();
    await page.getByTestId('toggle-locale').click();
    await page.getByTestId('toggle-currency').click();
    await page.getByTestId('share-url-btn').click();
    const sharedUrl = page.url();
    expect(sharedUrl).toContain('?s=');

    await page.evaluate(() => window.localStorage.clear());
    await page.goto(sharedUrl);
    await expect(page.getByTestId('active-model-bge-m3')).toBeVisible();
  });

  test('navigates Explore, Compare, Models and validates mobile 390px layout with zero horizontal overflow', async ({ page }) => {
    await page.goto('./');
    await page.getByTestId('nav-mode-explore').click();
    await expect(page.getByText(/所有・検討中のMac|Inspect What Runs/)).toBeVisible();

    await page.getByTestId('nav-mode-compare').click();
    await expect(page.getByTestId('export-csv-btn')).toBeVisible();

    await page.getByTestId('nav-mode-models').click();
    await expect(page.getByText('DeepSeek-R1').first()).toBeVisible();

    // Mobile 390px check across Race, Simulate, Create, and Build
    await page.setViewportSize({ width: 390, height: 844 });
    for (const mode of ['race', 'simulate', 'create', 'build']) {
      await page.getByTestId(`nav-mode-${mode}`).click();
      await page.waitForTimeout(300);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `Mobile 390px overflow in ${mode} mode`).toBeLessThanOrEqual(1);
    }
  });
});
