import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SiteConfig } from '../src/config/types';
import { readEmbedded } from '../src/config/embedded';
import { deleteCookies } from '../src/consent/cookies';
import { COOKIE_NAME, writeDecision } from '../src/consent/store';
import { createConsents } from '../src/index';
import { fixture } from './helpers';

const config = JSON.parse(fixture.envelope.payload) as SiteConfig;
// Con enlaces permanentes simples, WordPress entrega las rutas como parámetro.
const endpoints = {
  consents: 'https://sitio.cl/?rest_route=/dcwp/v1/consents',
  arsop: 'https://sitio.cl/?rest_route=/dcwp/v1/arsop/requests',
};
const fetchMock = vi.fn<typeof fetch>();

beforeAll(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));
afterAll(() => vi.restoreAllMocks());
beforeEach(() => {
  localStorage.clear();
  deleteCookies([COOKIE_NAME], location.hostname);
  window.dataLayer = [];
  fetchMock
    .mockReset()
    .mockImplementation(() => Promise.resolve(new Response('{}', { status: 503 })));
  vi.stubGlobal('fetch', fetchMock);
});

const consentUpdates = () =>
  (window.dataLayer ?? [])
    .map((entry) => Array.from(entry as ArrayLike<unknown>))
    .filter((entry) => entry[1] === 'update');

describe('modo embebido', () => {
  // Va primero: los componentes se registran una sola vez por página.
  it('registra el formulario y la política, y envía a la URL recibida', async () => {
    void createConsents().init({ embedded: { config, endpoints } });

    expect(customElements.get('doppio-policy')).toBeDefined();
    const form = document.createElement('doppio-arsop-form');
    document.body.append(form);
    const root = form.shadowRoot as ShadowRoot;
    const values = {
      name: 'Persona',
      email: 'p@example.com',
      right_type: 'access',
      message: 'Hola',
    };
    for (const [id, value] of Object.entries(values)) {
      (root.getElementById(id) as HTMLInputElement).value = value;
    }
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));

    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([endpoints.arsop]);
    form.remove();
  });

  it('aplica la decisión guardada dentro de init, sin pedir ni guardar la configuración', () => {
    writeDecision(config, ['analytics']);
    const instance = createConsents();

    void instance.init({ embedded: { config, endpoints } });

    expect(instance.get('analytics')).toBe(true);
    expect(consentUpdates().at(-1)?.[2]).toMatchObject({ analytics_storage: 'granted' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });

  it('bloquea por patrón desde la primera visita', () => {
    const rules = [{ category: 'marketing', name: 'x', provider: 'x', pattern: 'tracker.test' }];
    const instance = createConsents();

    void instance.init({
      embedded: { config: { ...config, banner: { ...config.banner, scripts: rules } }, endpoints },
    });
    const script = document.createElement('script');
    script.src = 'https://tracker.test/t.js';

    expect(script.type).toBe('text/plain');
  });

  it('registra las decisiones en la URL tal cual, con su propia cola', async () => {
    const instance = createConsents();
    await expect(instance.init({ embedded: { config, endpoints } })).resolves.toMatchObject({
      status: 'ready',
      source: 'embedded',
    });

    instance.save(['analytics']);

    expect(fetchMock.mock.calls[0]?.[0]).toBe(endpoints.consents);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(Object.keys(localStorage)).toEqual(['doppio-consents:pending:embedded']);
  });

  it.each([
    ['sin configuración', { config: null, endpoints }, 'missing_config'],
    ['con un objeto que no sirve', { config: { schema: 1 }, endpoints }, 'malformed'],
    ['con otro schema', { config: { ...config, schema: 2 }, endpoints }, 'unsupported_schema'],
    ['sin dónde registrar', { config, endpoints: undefined }, 'malformed'],
    ['sin datos', null, 'missing_config'],
  ])('falla cerrado %s', (_case, settings, failure) => {
    expect(readEmbedded(settings).state).toEqual({ status: 'closed', failure });
  });
});
