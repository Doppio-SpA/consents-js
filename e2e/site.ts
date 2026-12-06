import { test as base, type Page } from '@playwright/test';

/**
 * Un test puede terminar con peticiones todavía en el interceptor (una recarga, una navegación, un
 * recurso lento). Se sueltan las rutas al final para que esos errores no lo hagan fallar.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await use(page);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  },
});

export const site = 'https://doppio.cl';
const local = 'http://localhost:4329';

export interface Api {
  status: number;
  body?: unknown;
}

const accepted = (): Api => ({
  status: 201,
  body: { recorded_at: '2026-05-01T14:30:00Z', hmac: 'x' },
});

/** Cuerpos recibidos por `POST /consents`, por página. */
export const consentPosts = new WeakMap<Page, { url: string; body: unknown }[]>();

/** Sirve el sitio de prueba bajo el dominio firmado y simula la API. Nada sale a la red. */
export async function visit(page: Page, api: () => Api, record: () => Api = accepted) {
  const requests: { url: string; version: string | undefined }[] = [];

  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(local)) return route.continue();
    if (!url.startsWith(`${site}/`)) return route.abort();

    // Firefox reenvía `Host: doppio.cl`, que el servidor de vista previa rechaza.
    const headers = { ...route.request().headers(), host: new URL(local).host };
    const response = await route.fetch({ url: url.replace(site, local), headers });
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

  const posts: { url: string; body: unknown }[] = [];
  consentPosts.set(page, posts);
  await page.route('https://consents.doppio.cl/api/v1/consents**', (route) => {
    posts.push({ url: route.request().url(), body: route.request().postDataJSON() });
    const { status, body } = record();
    return route.fulfill({
      status,
      json: body ?? {},
      headers: { 'Access-Control-Allow-Origin': site },
    });
  });

  await page.goto(`${site}/`);
  return requests;
}

export const state = (page: Page) => page.evaluate('window.DoppioConsents.ready');
