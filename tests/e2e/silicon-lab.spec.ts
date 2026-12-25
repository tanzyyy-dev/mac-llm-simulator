import { expect, test } from '@playwright/test';

test.describe('Silicon Lab — End-to-End Verification', () => {
  test('loads with real default multi-model workload, zero console errors, and switches operational modes', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('./');
    await expect(page.getByText('Silicon Lab').first()).toBeVisible();

    // Non-empty default preset loaded (Local Coding Assistant: Qwen3 32B + Qwen3-Embedding 8B)
    await expect(page.getByTestId('active-model-qwen3-32b')).toBeVisible();
    await expect(page.getByTestId('active-model-qwen3-embedding-8b')).toBeVisible();
    await expect(page.getByTestId('inspector-price')).toBeVisible();

    // Switch operational modes: Sequential -> Concurrent -> Pipeline -> Resident
    await page.getByTestId('op-mode-sequential').click();
    await page.getByTestId('op-mode-concurrent').click();
    await page.getByTestId('op-mode-pipeline').click();
    await page.getByTestId('op-mode-resident').click();

    expect(errors.filter((e) => !e.includes('WebGL'))).toEqual([]);
  });

  test('supports multi-category model addition, OOM detection, and Unverified model handling', async ({ page }) => {
    await page.goto('./');

    // Add an Image model and Unverified Video model
    await page.getByTestId('add-model-flux-1-schnell').click();
    await expect(page.getByTestId('result-model-flux-1-schnell')).toBeVisible();

    await page.getByTestId('add-model-hunyuan-video-13b').click();
    await expect(page.getByTestId('result-model-hunyuan-video-13b')).toBeVisible();
    await expect(page.getByTestId('result-model-hunyuan-video-13b')).toContainText(/未検証|Unverified/);

    // Switch to 16GB MacBook Air to verify Insufficient Memory verdict + price recalculation
    const priceBefore = await page.getByTestId('inspector-price').textContent();
    await page.getByTestId('select-mac-family').selectOption('macbook-air-13-m5');
    await page.getByTestId('select-mem-16').click();
    const priceAfter = await page.getByTestId('inspector-price').textContent();
    expect(priceAfter).not.toBe(priceBefore);
    await expect(page.getByText(/メモリ不足|Insufficient Memory/).first()).toBeVisible();
  });

  test('switches 3D/2D workspace views, Exploded View, i18n (JA/EN), currency (JPY/USD), and theme', async ({ page }) => {
    await page.goto('./');

    await page.getByTestId('toggle-exploded').click();
    await page.getByTestId('view-tab-memory3d').click();
    await page.getByTestId('view-tab-flow3d').click();
    await page.getByTestId('view-tab-landscape3d').click();
    await page.getByTestId('view-tab-charts2d').click();

    // Force 2D Lite fallback and verify full usability
    await page.getByTestId('toggle-2d-mode').click();
    await page.getByTestId('view-tab-memory3d').click();
    await expect(page.getByText(/Metal GPU Limit/)).toBeVisible();

    // Switch JA -> EN and JPY -> USD
    await page.getByTestId('toggle-locale').click();
    await expect(page.getByText('Configured Price')).toBeVisible();
    await page.getByTestId('toggle-currency').click();
    await expect(page.getByTestId('inspector-price')).toContainText('$');

    // Toggle light/dark theme
    await page.getByTestId('toggle-theme').click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
  });

  test('persists and restores configuration from shared URL', async ({ page }) => {
    await page.goto('./');
    await page.getByTestId('preset-selector').selectOption('voice-assistant');
    await expect(page.getByTestId('active-model-whisper-large-v3-turbo')).toBeVisible();
    await expect(page.getByTestId('active-model-kokoro-82m')).toBeVisible();

    await page.getByTestId('share-url-btn').click();
    const sharedUrl = page.url();
    expect(sharedUrl).toContain('?s=');

    // Open in fresh page with cleared localStorage
    await page.evaluate(() => window.localStorage.clear());
    await page.goto(sharedUrl);
    await expect(page.getByTestId('active-model-whisper-large-v3-turbo')).toBeVisible();
    await expect(page.getByTestId('active-model-kokoro-82m')).toBeVisible();
  });

  test('navigates all 4 modes (Build, Explore, Compare, Model Explorer) and responsive mobile tabs', async ({ page }) => {
    await page.goto('./');
    await page.getByTestId('nav-mode-explore').click();
    await expect(page.getByText(/所有・検討中のMac|Inspect What Runs/)).toBeVisible();

    await page.getByTestId('nav-mode-compare').click();
    await expect(page.getByTestId('export-csv-btn')).toBeVisible();

    await page.getByTestId('nav-mode-models').click();
    await expect(page.getByText('DeepSeek-R1').first()).toBeVisible();

    // Verify Mobile Layout
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('nav-mode-build').click();
    await expect(page.getByTestId('mobile-tab-workload')).toBeVisible();
    await expect(page.getByTestId('mobile-tab-workspace')).toBeVisible();
    await expect(page.getByTestId('mobile-tab-inspector')).toBeVisible();
    await page.getByTestId('mobile-tab-inspector').click();
    await expect(page.getByTestId('inspector-price')).toBeVisible();
  });
});
