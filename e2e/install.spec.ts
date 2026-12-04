import { expect, test } from '@playwright/test';
import pkg from '../packages/core/package.json' with { type: 'json' };

test('el núcleo queda disponible desde el primer script del head', async ({ page }) => {
  await page.goto('/');

  const first = page.locator('head script').first();
  await expect(first).toHaveAttribute('src', `/vendor/consents-${pkg.version}.js`);
  await expect(first).not.toHaveAttribute('type', 'module');
  expect(await page.evaluate('window.consents.version')).toBe(pkg.version);
});
