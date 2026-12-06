import { expect } from '@playwright/test';
import fixture from '../packages/core/test/fixtures/platform-config.json' with { type: 'json' };
import { type Api, consentPosts, state, test, visit } from './site';

const config = () => ({ status: 200, body: fixture.envelope });
const uuid = expect.stringMatching(/^[0-9a-f-]{36}$/);

test('registra cada decisión, también la que recarga la página', async ({ page, context }) => {
  await visit(page, config);
  await state(page);
  const posts = () => consentPosts.get(page) ?? [];
  expect((await context.cookies()).map((cookie) => cookie.name)).toEqual([]);

  await page.getByRole('button', { name: 'Aceptar todo', exact: true }).click();
  await expect.poll(() => posts().length).toBe(1);

  const reloaded = page.waitForEvent('load');
  await page.evaluate('window.DoppioConsents.save([])');
  await reloaded;
  await state(page);

  expect(posts().map((post) => post.body)).toEqual([
    {
      anonymous_id: uuid,
      policy_version: 1,
      categories: ['necessary', 'preferences', 'analytics', 'marketing'],
    },
    { anonymous_id: uuid, policy_version: 1, categories: ['necessary'] },
  ]);
  expect(posts()[0]?.url).toBe('https://consents.doppio.cl/api/v1/consents?site_key=pk_example');
});

test('reintenta en la siguiente visita si el envío falla', async ({ page }) => {
  let response: Api = { status: 503 };
  await visit(page, config, () => response);
  await state(page);
  const posts = () => consentPosts.get(page) ?? [];

  await page.getByRole('button', { name: 'Rechazar todo', exact: true }).click();
  await expect.poll(() => posts().length).toBe(1);

  response = { status: 201 };
  await page.reload();
  await expect.poll(() => posts().length).toBe(2);
  await expect
    .poll(() => page.evaluate('localStorage.getItem("doppio-consents:pending:pk_example")'))
    .toBeNull();
  expect(posts()[1]?.body).toEqual(posts()[0]?.body);
});
