import { expect, test } from '@playwright/test';

test.describe('Silicon Lab — Phase 2 End-to-End Verification', () => {
  test('launches in Standard Mode with curated preset, zero console errors, and operational modes', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('./');
    await expect(page.getByTestId('standard-workspace')).toBeVisible();
    await expect(page.getByTestId('active-model-qwen3-32b')).toBeVisible();
    await expect(page.getByTestId('active-model-qwen3-embedding-8b')).toBeVisible();
    await expect(page.getByTestId('inspector-price')).toBeVisible();

    // Switch operational modes in Standard Mode
    await page.getByTestId('op-mode-sequential').click();
    await page.getByTestId('op-mode-concurrent').click();
    await page.getByTestId('op-mode-pipeline').click();
    await page.getByTestId('op-mode-resident').click();

    expect(errors.filter((e) => !e.includes('WebGL'))).toEqual([]);
  });

  test('supports multi-category additions, OOM detection, Unverified models, and BTO customization in Standard Mode', async ({ page }) => {
    await page.goto('./');

    // Add Image & Unverified Video models
    await page.getByTestId('add-model-flux-1-schnell').click();
    await expect(page.getByTestId('active-model-flux-1-schnell')).toBeVisible();

    await page.getByTestId('add-model-hunyuan-video-13b').click();
    await expect(page.getByTestId('active-model-hunyuan-video-13b')).toBeVisible();
    await expect(page.getByTestId('active-model-hunyuan-video-13b')).toContainText(/未検証|Unverified/);

    // Switch to 16GB MacBook Air via BTO cards to verify OOM & live price change
    const priceBefore = await page.getByTestId('inspector-price').textContent();
    await page.getByTestId('bto-mac-macbook-air-13-m5').click();
    await page.getByTestId('select-mem-16').click();
    const priceAfter = await page.getByTestId('inspector-price').textContent();
    expect(priceAfter).not.toBe(priceBefore);
    await expect(page.getByText(/メモリ不足|Insufficient Memory/).first()).toBeVisible();
  });

  test('shares state seamlessly between Standard Mode and Expert Mode (with collapsible panes)', async ({ page }) => {
    await page.goto('./');

    // Pick Voice Assistant preset in Standard Mode
    await page.getByTestId('preset-pill-voice-assistant').click();
    await expect(page.getByTestId('active-model-whisper-large-v3-turbo')).toBeVisible();
    await expect(page.getByTestId('active-model-kokoro-82m')).toBeVisible();

    // Switch to Expert Mode -> same models preserved!
    await page.getByTestId('ui-mode-expert').click();
    await expect(page.getByTestId('active-model-whisper-large-v3-turbo')).toBeVisible();
    await expect(page.getByTestId('active-model-kokoro-82m')).toBeVisible();

    // Verify collapsible left & right panes in Expert Mode
    await page.getByTestId('collapse-left-pane').click();
    await expect(page.getByTestId('active-model-whisper-large-v3-turbo')).toBeHidden();
    await page.getByTestId('collapse-left-pane').click();
    await expect(page.getByTestId('active-model-whisper-large-v3-turbo')).toBeVisible();

    await page.getByTestId('collapse-right-pane').click();
    await page.getByTestId('collapse-right-pane').click();

    // Switch Expert 3D/2D views
    await page.getByTestId('view-tab-memory3d').click();
    await page.getByTestId('view-tab-flow3d').click();
    await page.getByTestId('view-tab-landscape3d').click();
    await page.getByTestId('view-tab-charts2d').click();

    // Switch back to Standard Mode
    await page.getByTestId('ui-mode-standard').click();
    await expect(page.getByTestId('standard-workspace')).toBeVisible();
  });

  test('expands Detailed Analysis, toggles JA/EN, JPY/USD, Light/Dark, and restores shared URL', async ({ page }) => {
    await page.goto('./');

    await page.getByTestId('toggle-detailed-analysis').click();
    await page.getByTestId('detail-tab-flow3d').click();
    await page.getByTestId('detail-tab-models').click();
    await page.getByTestId('detail-tab-charts2d').click();

    // Toggle JA -> EN, JPY -> USD, Dark -> Light
    await page.getByTestId('toggle-locale').click();
    await expect(page.getByText('Find the right Mac for your local AI.')).toBeVisible();
    await page.getByTestId('toggle-currency').click();
    await expect(page.getByTestId('inspector-price')).toContainText('$');
    await page.getByTestId('toggle-theme').click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);

    // Share URL & verify restoration
    await page.getByTestId('preset-pill-private-rag').click();
    await page.getByTestId('share-url-btn').click();
    const sharedUrl = page.url();
    expect(sharedUrl).toContain('?s=');

    await page.evaluate(() => window.localStorage.clear());
    await page.goto(sharedUrl);
    await expect(page.getByTestId('active-model-bge-m3')).toBeVisible();
    await expect(page.getByTestId('active-model-qwen3-30b-a3b')).toBeVisible();
  });

  test('navigates all 4 modes and validates mobile 390px layout with zero horizontal overflow', async ({ page }) => {
    await page.goto('./');
    await page.getByTestId('nav-mode-explore').click();
    await expect(page.getByText(/所有・検討中のMac|Inspect What Runs/)).toBeVisible();

    await page.getByTestId('nav-mode-compare').click();
    await expect(page.getByTestId('export-csv-btn')).toBeVisible();

    await page.getByTestId('nav-mode-models').click();
    await expect(page.getByText('DeepSeek-R1').first()).toBeVisible();

    // Mobile 390px check in Standard Mode
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('nav-mode-build').click();
    await expect(page.getByTestId('standard-workspace')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
