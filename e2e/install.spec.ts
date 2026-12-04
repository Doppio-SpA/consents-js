import { expect, test } from '@playwright/test';
import pkg from '../packages/core/package.json' with { type: 'json' };
import fixture from '../packages/core/test/fixtures/platform-config.json' with { type: 'json' };
import { state, visit } from './site';

test('el núcleo queda disponible desde el primer script del head', async ({ page }) => {
  await visit(page, () => ({ status: 503 }));

  const first = page.locator('head script').first();
  await expect(first).toHaveAttribute('src', `/vendor/consents-${pkg.version}.js`);
  await expect(first).not.toHaveAttribute('type', 'module');
  expect(await page.evaluate('window.DoppioConsents.version')).toBe(pkg.version);
});

test('carga y verifica la configuración, y la conserva si la API cae', async ({ page }) => {
  let down = false;
  const requests = await visit(page, () =>
    down ? { status: 503 } : { status: 200, body: fixture.envelope },
  );

  expect(await state(page)).toMatchObject({ status: 'ready', source: 'network', verified: true });
  expect(requests[0]).toEqual({
    url: 'https://consents.doppio.cl/api/v1/config?site_key=pk_example',
    version: pkg.version,
  });

  down = true;
  await page.reload();

  expect(await state(page)).toMatchObject({ status: 'ready', source: 'cache', failure: 'http' });
});

test('sin Ed25519 en el navegador confía en HTTPS y lo indica', async ({ page }) => {
  await page.addInitScript(() => {
    crypto.subtle.importKey = () =>
      Promise.reject(new DOMException('Unrecognized algorithm', 'NotSupportedError'));
  });
  await visit(page, () => ({ status: 200, body: fixture.envelope }));

  expect(await state(page)).toMatchObject({ status: 'ready', source: 'network', verified: false });
  await expect(page.getByRole('dialog', { name: 'Tu privacidad nos importa' })).toBeVisible();
});

test('falla cerrado ante una configuración alterada', async ({ page }) => {
  await visit(page, () => ({ status: 200, body: { ...fixture.envelope, payload: '{}' } }));

  expect(await state(page)).toEqual({ status: 'closed', failure: 'bad_signature' });
});
