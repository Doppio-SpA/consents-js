import { expect, type Page } from '@playwright/test';
import fixture from '../packages/core/test/fixtures/platform-config.json' with { type: 'json' };
import { state, test, visit } from './site';

async function open(page: Page) {
  const requests = await visit(page, () => ({ status: 200, body: fixture.envelope }));
  await state(page);
  // Se pierde si la página se recarga: confirma que se navega con View Transitions.
  await page.evaluate('window.sameDocument = true');
  return requests;
}

async function follow(page: Page, link: string, heading: string) {
  await page.getByRole('link', { name: link }).click();
  await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
  expect(await page.evaluate('window.sameDocument')).toBe(true);
}

const executed = (page: Page) =>
  page.evaluate(() => {
    const demo = (window as unknown as { demo: string[] }).demo;
    const count = (name: string) => demo.filter((entry) => entry === name).length;
    return { analytics: count('analytics'), inline: count('inline'), otra: count('otra') };
  });

/** Da tiempo a que Astro termine de ejecutar los scripts de la página nueva. */
const settle = (page: Page) => page.waitForTimeout(500);

test('instala la librería desde el propio sitio, con la versión en el nombre', async ({ page }) => {
  await open(page);

  const first = page.locator('head > script').first();
  await expect(first).toHaveAttribute('src', /^\/vendor\/consents-\d+\.\d+\.\d+\.js$/);
});

test('conserva el banner al navegar y no vuelve a pedir la configuración', async ({ page }) => {
  const requests = await open(page);

  await follow(page, 'Otra página', 'Otra página');

  await expect(page.getByRole('dialog', { name: 'Tu privacidad nos importa' })).toBeVisible();
  await expect(page.locator('#doppio-consents')).toHaveCount(1);
  await expect(page.locator('[data-doppio-spacer]')).toHaveCount(1);
  expect(requests).toHaveLength(1);

  await page.goBack();
  await expect(page.getByRole('dialog', { name: 'Tu privacidad nos importa' })).toBeVisible();
});

test('activa una sola vez lo que se acepta después de navegar', async ({ page }) => {
  await open(page);
  await follow(page, 'Otra página', 'Otra página');
  await settle(page);
  expect(await executed(page)).toEqual({ analytics: 0, inline: 0, otra: 0 });

  await page.getByRole('button', { name: 'Aceptar todo' }).click();
  await settle(page);

  expect(await executed(page)).toEqual({ analytics: 1, inline: 1, otra: 1 });
});

test('no repite al navegar los scripts que ya corrieron, y activa los nuevos', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Aceptar todo' }).click();
  await expect.poll(() => executed(page)).toEqual({ analytics: 1, inline: 1, otra: 0 });

  await follow(page, 'Otra página', 'Otra página');
  await settle(page);

  expect(await executed(page)).toEqual({ analytics: 1, inline: 1, otra: 1 });
  await expect(page.locator('iframe[title="Otro video"]')).toHaveAttribute(
    'src',
    '/demo/video.html',
  );
});

test('mantiene bloqueados los iframes de la página nueva', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Rechazar todo', exact: true }).click();

  await follow(page, 'Otra página', 'Otra página');

  await expect(page.getByRole('button', { name: 'Aceptar y mostrar' })).toBeVisible();
  expect(await page.locator('iframe[title="Otro video"]').getAttribute('src')).toBeNull();
});

test('el formulario ARSOP funciona al llegar navegando', async ({ page }) => {
  await open(page);

  await follow(page, 'Tus derechos', 'Tus derechos');

  await expect(page.getByRole('button', { name: 'Enviar solicitud' })).toBeVisible();
});
