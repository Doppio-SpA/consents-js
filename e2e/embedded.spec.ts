import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import fixture from '../packages/core/test/fixtures/platform-config.json' with { type: 'json' };
import { site, state, test } from './site';

const bundle = readFileSync(new URL('../packages/core/dist-e2e/consents.iife.js', import.meta.url));
const endpoints = {
  consents: `${site}/?rest_route=/dcwp/v1/consents`,
  arsop: `${site}/?rest_route=/dcwp/v1/arsop/requests`,
};
// Como lo escribiría el sitio: `<` escapado para que ningún texto cierre la etiqueta.
const json = (value: unknown) => JSON.stringify(value).replaceAll('<', '\\u003c');

const html = (config: unknown) => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Sitio</title>
<script type="application/json" id="settings">${json({ config, endpoints })}</script>
<script src="/consents.js" data-settings="settings"></script>
<script>window.early = window.dataLayer.map((entry) => entry[1]);</script>
</head><body></body></html>`;

for (const [name, config] of [
  ['aplica la configuración embebida antes del siguiente script', fixture.envelope.payload],
  ['falla cerrado sin configuración embebida', 'null'],
] as const) {
  test(name, async ({ page }) => {
    const requests: string[] = [];
    await page.route('**/*', (route) => {
      const url = route.request().url();
      requests.push(url);
      if (url === `${site}/`) {
        return route.fulfill({ contentType: 'text/html', body: html(JSON.parse(config)) });
      }
      if (url === `${site}/consents.js`) {
        return route.fulfill({ contentType: 'text/javascript', body: bundle });
      }
      if (url === endpoints.consents) return route.fulfill({ status: 201, json: {} });
      return route.abort();
    });
    await page.goto(`${site}/`);

    if (config === 'null') {
      expect(await state(page)).toEqual({ status: 'closed', failure: 'missing_config' });
      await expect(page.getByRole('dialog')).toHaveCount(0);
    } else {
      expect(await state(page)).toMatchObject({ status: 'ready', source: 'embedded' });
      expect(await page.evaluate('window.early')).toEqual(['default', 'update']);
      await page.getByRole('button', { name: 'Aceptar todo' }).click();
      await expect.poll(() => requests).toContain(endpoints.consents);
    }
    expect(requests.filter((url) => url.includes('consents.doppio.cl'))).toEqual([]);
  });
}
