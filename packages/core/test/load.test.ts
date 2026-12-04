import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_API_URL, loadConfig, type LoadOptions } from '../src/config/load';
import { fixture, fixtureKeyring, testSigner } from './helpers';

const options: LoadOptions = {
  siteKey: 'pk_test',
  apiUrl: DEFAULT_API_URL,
  version: '1.2.3',
  keyring: fixtureKeyring,
  hostname: 'doppio.cl',
};
const cacheKey = 'doppio-consents:config:pk_test';

const fetchMock = vi.fn<typeof fetch>();
const ok = (body: unknown = fixture.envelope) =>
  new Response(JSON.stringify(body), { status: 200, headers: { ETag: fixture.etag } });
const sentHeaders = (call: number) => fetchMock.mock.calls[call]?.[1]?.headers;

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('loadConfig', () => {
  it('pide la configuración a producción con la site key y la versión', async () => {
    fetchMock.mockResolvedValue(ok());

    const state = await loadConfig(options);

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://consents.doppio.cl/api/v1/config?site_key=pk_test',
    );
    expect(sentHeaders(0)).toEqual({ 'X-Consents-Library-Version': '1.2.3' });
    expect(state).toMatchObject({ status: 'ready', source: 'network' });
  });

  it('reenvía el ETag y reutiliza la copia ante un 304', async () => {
    fetchMock
      .mockResolvedValueOnce(ok())
      .mockResolvedValueOnce(new Response(null, { status: 304 }));
    await loadConfig(options);

    const state = await loadConfig(options);

    expect(sentHeaders(1)).toMatchObject({ 'If-None-Match': fixture.etag });
    expect(state).toMatchObject({ status: 'ready', source: 'network' });
    expect(state).not.toHaveProperty('failure');
  });

  it.each([
    ['un error de red', () => Promise.reject(new TypeError('offline')), 'network'],
    ['un error HTTP', () => Promise.resolve(new Response('{}', { status: 503 })), 'http'],
    ['una respuesta que no es JSON', () => Promise.resolve(new Response('<html>')), 'network'],
    [
      'una firma que no verifica',
      () => Promise.resolve(ok({ ...fixture.envelope, payload: '{}' })),
      'bad_signature',
    ],
  ])('usa la última configuración válida ante %s', async (_case, respond, failure) => {
    fetchMock.mockResolvedValueOnce(ok()).mockImplementationOnce(respond);
    await loadConfig(options);
    const saved = localStorage.getItem(cacheKey);

    const state = await loadConfig(options);

    expect(state).toMatchObject({ status: 'ready', source: 'cache', failure });
    expect(localStorage.getItem(cacheKey)).toBe(saved);
  });

  it('falla cerrado si la API falla y no hay copia', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));

    expect(await loadConfig(options)).toEqual({ status: 'closed', failure: 'network' });
  });

  it.each([
    ['no es JSON', 'basura'],
    ['está alterada', JSON.stringify({ envelope: { ...fixture.envelope, payload: '{}' } })],
  ])('descarta una copia guardada que %s', async (_case, stored) => {
    localStorage.setItem(cacheKey, stored);
    fetchMock.mockRejectedValue(new TypeError('offline'));

    expect(await loadConfig(options)).toEqual({ status: 'closed', failure: 'network' });
    expect(sentHeaders(0)).not.toHaveProperty('If-None-Match');
  });

  it('deja de aceptar la copia cuando su llave sale del llavero', async () => {
    fetchMock.mockResolvedValueOnce(ok()).mockRejectedValueOnce(new TypeError('offline'));
    await loadConfig(options);

    const state = await loadConfig({ ...options, keyring: (await testSigner()).keyring });

    expect(state).toEqual({ status: 'closed', failure: 'network' });
  });

  it('funciona aunque localStorage esté bloqueado', async () => {
    const blocked = () => {
      throw new DOMException('SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    fetchMock.mockResolvedValue(ok());

    expect(await loadConfig(options)).toMatchObject({ status: 'ready', source: 'network' });
  });
});
