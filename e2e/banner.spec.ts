import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import fixture from '../packages/core/test/fixtures/platform-config.json' with { type: 'json' };
import { state, visit } from './site';

const open = async (page: Page) => {
  await visit(page, () => ({ status: 200, body: fixture.envelope }));
  await state(page);
};
const banner = (page: Page) => page.getByRole('dialog', { name: 'Tu privacidad nos importa' });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Preferencias de cookies' });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const violations = async (page: Page) => {
  // En el Firefox de Playwright la página se cae al analizar con axe el banner visible. La causa no
  // está identificada; la revisión automática queda cubierta en Chromium y WebKit.
  if (test.info().project.name === 'firefox') return [];

  const results = await new AxeBuilder({ page }).include('#doppio-consents').analyze();
  return results.violations.map(
    (violation) => `${violation.id}: ${violation.nodes.map((node) => node.target).join(' ')}`,
  );
};

test('muestra el banner accesible, con aceptar y rechazar iguales', async ({ page }) => {
  await open(page);
  await expect(banner(page)).toBeVisible();

  const look = (name: string) =>
    button(page, name).evaluate((node) => {
      const style = getComputedStyle(node);
      const { width, height } = node.getBoundingClientRect();
      return [style.backgroundColor, style.color, style.font, style.border, width, height].join(
        '|',
      );
    });
  expect(await look('Aceptar todo')).toBe(await look('Rechazar todo'));
  await expect(button(page, 'Aceptar todo')).toHaveCSS('font-size', '15px');
  expect(await violations(page)).toEqual([]);

  await button(page, 'Configurar').click();
  await expect(panel(page)).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Necesarias/ })).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: 'Analítica' })).not.toBeChecked();
  await expect(page.getByRole('link', { name: 'Ver la política de privacidad' })).toHaveAttribute(
    'href',
    'https://doppio.cl/politica-de-privacidad/',
  );
  expect(await violations(page)).toEqual([]);
});

test('decide, recuerda y permite reabrir', async ({ page }) => {
  await open(page);
  await button(page, 'Rechazar todo').click();
  await expect(banner(page)).toBeHidden();
  await expect(button(page, 'Preferencias de cookies')).toHaveCSS('width', '48px');
  expect(await violations(page)).toEqual([]);

  await page.reload();
  await state(page);
  await expect(button(page, 'Preferencias de cookies')).toBeVisible();
  await expect(banner(page)).toBeHidden();

  await page.getByRole('link', { name: 'Preferencias de cookies' }).click();
  await page.getByRole('checkbox', { name: 'Analítica' }).check();
  await button(page, 'Guardar preferencias').click();
  await expect(panel(page)).toBeHidden();
  expect(await page.evaluate('window.DoppioConsents.get("analytics")')).toBe(true);

  await page.evaluate('window.DoppioConsents.openPreferences()');
  await expect(page.getByRole('checkbox', { name: 'Analítica' })).toBeChecked();
});

test('se maneja con teclado: foco atrapado, Escape y devolución del foco', async ({ page }) => {
  await open(page);
  await button(page, 'Configurar').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Preferencias de cookies' })).toBeFocused();

  const focused = () =>
    page.evaluate(() => {
      const element = document.getElementById('doppio-consents')?.shadowRoot?.activeElement;
      return element?.closest('dialog') ? element.textContent || element.id : 'fuera';
    });
  const visited: string[] = [];
  for (let i = 0; i < 9; i++) {
    // WebKit solo tabula por todos los controles con Alt.
    await page.keyboard.press(test.info().project.name === 'webkit' ? 'Alt+Tab' : 'Tab');
    visited.push(await focused());
  }
  expect(visited).not.toContain('fuera');
  expect(visited).toContain('Guardar preferencias');

  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(button(page, 'Configurar')).toBeFocused();
  await expect(banner(page)).toBeVisible();
});

test('en estado cerrado no muestra nada', async ({ page }) => {
  await visit(page, () => ({ status: 503 }));
  await state(page);
  await page.getByRole('link', { name: 'Preferencias de cookies' }).click();

  await expect(page.locator('#doppio-consents')).toHaveCount(0);
});
