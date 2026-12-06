import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';
import fixture from '../packages/core/test/fixtures/platform-config.json' with { type: 'json' };
import { consentPosts, state, test, visit } from './site';

const config = () => ({ status: 200, body: fixture.envelope });

test('no carga el contenido incrustado hasta aceptar su categoría', async ({ page }) => {
  const loaded: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/demo/video.html')) loaded.push(request.url());
  });
  await visit(page, config);
  await state(page);
  const accept = page.getByRole('button', { name: 'Aceptar y mostrar' });
  await expect(accept).toBeVisible();
  expect(loaded).toEqual([]);

  const box = await page.locator('[data-doppio-embed]').boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(500);
  expect(box?.height).toBeGreaterThanOrEqual(300);
  // Ver banner.spec.ts: axe no se usa en Firefox.
  if (test.info().project.name !== 'firefox') {
    const results = await new AxeBuilder({ page }).include('[data-doppio-embed]').analyze();
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  }

  await accept.click();

  await expect(page.frameLocator('iframe').getByText('Contenido incrustado')).toBeVisible();
  await expect(page.locator('[data-doppio-embed]')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect
    .poll(() => consentPosts.get(page)?.map((post) => post.body))
    .toMatchObject([{ categories: ['necessary', 'marketing'] }]);
});

test('sin configuración queda bloqueado y sin botón', async ({ page }) => {
  await visit(page, () => ({ status: 503 }));
  await state(page);

  await expect(page.locator('iframe')).not.toHaveAttribute('src');
  await expect(page.getByRole('button', { name: 'Aceptar y mostrar' })).toHaveCount(0);
});
