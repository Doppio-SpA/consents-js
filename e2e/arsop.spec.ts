import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import fixture from '../packages/core/test/fixtures/platform-config.json' with { type: 'json' };
import { site, state, visit } from './site';

async function openForm(page: Page, status: () => number) {
  const posts: unknown[] = [];
  await visit(page, () => ({ status: 200, body: fixture.envelope }));
  await page.route('https://consents.doppio.cl/api/v1/arsop/requests**', (route) => {
    posts.push(route.request().postDataJSON());
    return route.fulfill({
      status: status(),
      json:
        status() === 201
          ? { tracking_code: 'AR-7KQ2-M9XD', received_at: '2026-05-01T14:30:00Z' }
          : { error: { code: 'server_error' } },
      headers: { 'Access-Control-Allow-Origin': site },
    });
  });
  await page.goto(`${site}/derechos/`);
  await state(page);
  // El banner inferior tapa el final de la página hasta que se decide.
  await page.getByRole('button', { name: 'Rechazar todo', exact: true }).click();
  return posts;
}

const fill = async (page: Page) => {
  await page.getByLabel('Nombre').fill('Persona Ejemplo');
  await page.getByLabel('Correo electrónico').fill('persona@example.com');
  await page.getByLabel('Derecho que quieres ejercer').selectOption('erasure');
  await page.getByLabel('Mensaje').fill('Quiero que eliminen mis datos.');
};
const send = (page: Page) => page.getByRole('button', { name: 'Enviar solicitud' });

test('envía una solicitud y muestra el código de seguimiento', async ({ page }) => {
  let status = 500;
  const posts = await openForm(page, () => status);
  const violations = async () => {
    // Ver banner.spec.ts: axe no se usa en Firefox.
    if (test.info().project.name === 'firefox') return [];
    const results = await new AxeBuilder({ page }).include('doppio-arsop-form').analyze();
    return results.violations.map((violation) => violation.id);
  };

  await send(page).click();
  await expect(page.getByLabel('Nombre')).toBeFocused();
  expect(posts).toEqual([]);
  expect(await violations()).toEqual([]);

  await fill(page);
  await send(page).click();
  await expect(page.getByRole('alert')).toContainText('No pudimos enviar');
  await expect(page.getByLabel('Mensaje')).toHaveValue('Quiero que eliminen mis datos.');

  status = 201;
  await send(page).click();
  await expect(page.getByText('AR-7KQ2-M9XD')).toBeVisible();
  expect(posts.at(-1)).toEqual({
    name: 'Persona Ejemplo',
    email: 'persona@example.com',
    right_type: 'erasure',
    message: 'Quiero que eliminen mis datos.',
    hp_reference: '',
  });
  expect(await violations()).toEqual([]);
});
