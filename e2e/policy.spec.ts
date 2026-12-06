import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import fixture from '../packages/core/test/fixtures/platform-config.json' with { type: 'json' };
import { e2eKey } from './signing-key';
import { site, state, test, visit } from './site';

const markdown = `## Qué datos tratamos

Tratamos **solo lo necesario**. <img src=x onerror="window.injected=true">

| Dato | Uso |
| --- | --- |
| Correo | Responderte |

- [Escríbenos](mailto:privacidad@doppio.cl)`;

async function open(page: Page, path: string, position?: string) {
  const config = JSON.parse(fixture.envelope.payload);
  if (position) config.banner.appearance.position = position;
  config.policy = { ...config.policy, url: null, content: markdown };
  const body = await (await e2eKey()).sign(JSON.stringify(config));
  await visit(page, () => ({ status: 200, body }));
  await page.goto(`${site}${path}`);
  await state(page);
}

// Ver banner.spec.ts: axe no se usa en Firefox.
const violations = async (page: Page, selector: string) => {
  if (test.info().project.name === 'firefox') return [];
  const results = await new AxeBuilder({ page }).include(selector).analyze();
  return results.violations.map((violation) => violation.id);
};

test('muestra la política vigente sin interpretar HTML', async ({ page }) => {
  await open(page, '/politica/');

  const policy = page.locator('doppio-policy');
  await expect(policy.getByRole('heading', { name: 'Qué datos tratamos' })).toBeVisible();
  await expect(policy.getByRole('cell', { name: 'Responderte' })).toBeVisible();
  await expect(policy.getByText('<img src=x', { exact: false })).toBeVisible();
  await expect(policy.locator('img')).toHaveCount(0);
  expect(await page.evaluate('window.injected')).toBeUndefined();
  expect(await violations(page, 'doppio-policy')).toEqual([]);
});

test('la deja leer desde el panel de preferencias', async ({ page }) => {
  await open(page, '/');
  await page.getByRole('button', { name: 'Configurar' }).click();
  await page.getByRole('button', { name: 'Ver la política de privacidad' }).click();

  await expect(page.getByRole('button', { name: 'Volver' })).toBeFocused();
  await expect(page.getByRole('cell', { name: 'Responderte' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Analítica' })).toBeHidden();
  expect(await violations(page, '#doppio-consents')).toEqual([]);

  await page.getByRole('button', { name: 'Volver' }).click();
  await expect(page.getByRole('checkbox', { name: 'Analítica' })).toBeVisible();
});

test('reserva espacio bajo el contenido hasta que se decide', async ({ page }) => {
  await open(page, '/');
  const spacer = page.locator('[data-doppio-spacer]');
  const banner = await page.getByRole('dialog').boundingBox();
  expect((await spacer.boundingBox())?.height).toBeGreaterThanOrEqual(banner?.height ?? Infinity);

  await page.getByRole('button', { name: 'Rechazar todo', exact: true }).click();
  await expect(spacer).toHaveCount(0);
});

const pageHeight = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight);

test('con tarjeta en escritorio no agrega espacio al final, ni antes ni después de decidir', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, '/', 'bottom_left');
  await expect(page.getByRole('dialog')).toBeVisible();
  const open_ = await pageHeight(page);
  await expect(page.locator('[data-doppio-spacer]')).toHaveCount(0);

  await page.getByRole('button', { name: 'Rechazar todo', exact: true }).click();
  await expect(page.locator('[data-doppio-spacer]')).toHaveCount(0);
  expect(await pageHeight(page)).toBe(open_);
});

test('tras decidir con barra no queda espacio extra al final', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, '/');
  const withBanner = await pageHeight(page);
  const spacer = page.locator('[data-doppio-spacer]');
  await expect(spacer).toHaveCount(1);
  expect(await spacer.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Rechazar todo', exact: true }).click();
  await expect(spacer).toHaveCount(0);
  expect(await pageHeight(page)).toBeLessThanOrEqual(withBanner);
});
