import { expect, test, type Page } from '@playwright/test';
import fixture from '../packages/core/test/fixtures/platform-config.json' with { type: 'json' };
import { e2eKey } from './signing-key';
import { site, state, visit } from './site';

/** La configuración real de la fixture, con un script asociado a analítica y otra llave. */
async function signedConfig() {
  const config = JSON.parse(fixture.envelope.payload);
  config.banner.scripts = [
    {
      category: 'analytics',
      name: 'Demo',
      provider: 'Demo',
      pattern: '/demo/tracker.js',
      cookies: ['_demo'],
    },
  ];
  return (await e2eKey()).sign(JSON.stringify(config));
}

const ran = (page: Page) => page.evaluate('window.demo');
const consentCalls = (page: Page) =>
  page.evaluate('window.dataLayer.map((args) => Array.from(args))') as Promise<
    [string, string, Record<string, unknown>][]
  >;

test('bloquea hasta aceptar, activa en orden y recuerda la decisión', async ({ page }) => {
  const body = await signedConfig();
  await visit(page, () => ({ status: 200, body }));
  expect(await state(page)).toMatchObject({ status: 'ready' });

  // Primera visita: los marcados no corren; el no marcado se insertó antes de conocer los patrones.
  expect(await ran(page)).toEqual(['tracker']);
  expect((await consentCalls(page))[0]?.slice(0, 2)).toEqual(['consent', 'default']);
  expect((await consentCalls(page))[0]?.[2].analytics_storage).toBe('denied');

  await page.reload();
  await state(page);
  // Segunda visita: la copia guardada bloquea también el no marcado.
  expect(await ran(page)).toEqual([]);

  await page.evaluate('window.DoppioConsents.save(["analytics"])');
  await expect.poll(() => ran(page)).toEqual(['analytics', 'inline', 'tracker']);
  expect((await consentCalls(page)).at(-1)?.[2]).toMatchObject({
    analytics_storage: 'granted',
    ad_storage: 'denied',
  });

  await page.reload();
  await state(page);
  await expect
    .poll(async () => [...((await ran(page)) as string[])].sort())
    .toEqual(['analytics', 'inline', 'tracker']);
});

test('al retirar el consentimiento borra las cookies, recarga y vuelve a bloquear', async ({
  page,
  context,
}) => {
  const body = await signedConfig();
  await visit(page, () => ({ status: 200, body }));
  await state(page);
  await page.evaluate('window.DoppioConsents.save(["analytics"])');
  await page.evaluate('document.cookie = "_demo=1; Path=/"');

  const reloaded = page.waitForEvent('load');
  await page.evaluate('window.DoppioConsents.save([])');
  await reloaded;
  await state(page);

  expect(await ran(page)).toEqual([]);
  const cookies = (await context.cookies(site)).map((cookie) => cookie.name);
  expect(cookies.sort()).toEqual(['doppio_consent', 'doppio_consent_id']);
});

test('sin configuración válida no activa nada', async ({ page }) => {
  await visit(page, () => ({ status: 503 }));
  await state(page);

  expect(await page.evaluate('window.DoppioConsents.save(["analytics"])')).toBe(false);
  expect(await ran(page)).toEqual(['tracker']);
  await expect(page.locator('script[type="text/plain"][data-consent]')).toHaveCount(2);
});
