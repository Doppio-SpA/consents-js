import { expect, test, type Page } from '@playwright/test';
import pkg from '../packages/core/package.json' with { type: 'json' };
import fixture from '../packages/core/test/fixtures/platform-config.json' with { type: 'json' };

const site = 'https://doppio.cl';
const local = 'http://localhost:4329';

interface Api {
  status: number;
  body?: unknown;
}

/** Sirve el sitio de prueba bajo el dominio firmado y simula la API. Nada sale a la red. */
async function visit(page: Page, api: () => Api) {
  const requests: { url: string; version: string | undefined }[] = [];

  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(local)) return route.continue();
    if (!url.startsWith(`${site}/`)) return route.abort();

    const response = await route.fetch({ url: url.replace(site, local) });
    return route.fulfill({ response });
  });
  await page.route('https://consents.doppio.cl/api/v1/config**', (route) => {
    requests.push({
      url: route.request().url(),
      version: route.request().headers()['x-consents-library-version'],
    });
    const { status, body } = api();
    return route.fulfill({
      status,
      json: body ?? {},
      headers: { 'Access-Control-Allow-Origin': site },
    });
  });

  await page.goto(`${site}/`);
  return requests;
}

const state = (page: Page) => page.evaluate('window.DoppioConsents.ready');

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

  expect(await state(page)).toMatchObject({ status: 'ready', source: 'network' });
  expect(requests[0]).toEqual({
    url: 'https://consents.doppio.cl/api/v1/config?site_key=pk_example',
    version: pkg.version,
  });

  down = true;
  await page.reload();

  expect(await state(page)).toMatchObject({ status: 'ready', source: 'cache', failure: 'http' });
});

test('falla cerrado ante una configuración alterada', async ({ page }) => {
  await visit(page, () => ({ status: 200, body: { ...fixture.envelope, payload: '{}' } }));

  expect(await state(page)).toEqual({ status: 'closed', failure: 'bad_signature' });
});
