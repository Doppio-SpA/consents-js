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

/** Simula un navegador sin Ed25519 en WebCrypto. */
const withoutEd25519 = () =>
  vi
    .spyOn(crypto.subtle, 'importKey')
    .mockRejectedValue(new DOMException('Unrecognized algorithm', 'NotSupportedError'));
const stored = () => JSON.parse(localStorage.getItem(cacheKey) ?? 'null');
/** Misma configuración con otro texto y una firma que no corresponde. */
const unsigned = {
  ...fixture.envelope,
  payload: fixture.envelope.payload.replace('Aceptar todo', 'Aceptar Todo'),
};

describe('navegador sin Ed25519', () => {
  afterEach(() => vi.restoreAllMocks());

  it('acepta lo recibido por HTTPS y lo guarda como no verificado', async () => {
    withoutEd25519();
    fetchMock.mockResolvedValue(ok(unsigned));

    const state = await loadConfig(options);

    expect(state).toMatchObject({ status: 'ready', source: 'network', verified: false });
    expect(stored().verified).toBe(false);
  });

  it('también cuando no hay WebCrypto', async () => {
    vi.stubGlobal('crypto', {});
    fetchMock.mockResolvedValue(ok());

    expect(await loadConfig(options)).toMatchObject({ status: 'ready', verified: false });
  });

  it('usa la copia no verificada si la API falla', async () => {
    withoutEd25519();
    fetchMock.mockResolvedValueOnce(ok()).mockRejectedValueOnce(new TypeError('offline'));
    await loadConfig(options);

    expect(await loadConfig(options)).toMatchObject({ source: 'cache', verified: false });
  });

  it('no reemplaza una copia verificada con una sin verificar', async () => {
    fetchMock.mockResolvedValueOnce(ok());
    await loadConfig(options);
    const saved = localStorage.getItem(cacheKey);

    withoutEd25519();
    fetchMock.mockResolvedValueOnce(ok(unsigned));
    const state = await loadConfig(options);

    expect(state).toMatchObject({ source: 'network', verified: false });
    expect(localStorage.getItem(cacheKey)).toBe(saved);

    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    expect(await loadConfig(options)).toMatchObject({ source: 'cache', verified: true });
  });

  it.each([
    ['un key_id desconocido', { key_id: 'k_otra' }, 'doppio.cl', 'unknown_key'],
    ['un dominio ajeno', {}, 'otro.cl', 'domain_mismatch'],
  ])('sigue fallando cerrado ante %s', async (_case, change, hostname, failure) => {
    withoutEd25519();
    fetchMock.mockResolvedValue(ok({ ...fixture.envelope, ...change }));

    expect(await loadConfig({ ...options, hostname })).toEqual({ status: 'closed', failure });
  });

  it('no confía en una API sin HTTPS', async () => {
    withoutEd25519();
    fetchMock.mockResolvedValue(ok());

    const state = await loadConfig({ ...options, apiUrl: 'http://consents.test/api/v1' });

    expect(state).toEqual({ status: 'closed', failure: 'bad_signature' });
  });

  it('no confunde una llave inválida con falta de soporte', async () => {
    fetchMock.mockResolvedValue(ok());

    const keyring = { [fixture.envelope.key_id]: btoa('llave corta') };

    expect(await loadConfig({ ...options, keyring })).toEqual({
      status: 'closed',
      failure: 'bad_signature',
    });
  });

  it('con Ed25519, una copia marcada como no verificada se comprueba igual', async () => {
    localStorage.setItem(cacheKey, JSON.stringify({ envelope: unsigned, verified: false }));
    fetchMock.mockRejectedValue(new TypeError('offline'));

    expect(await loadConfig(options)).toEqual({ status: 'closed', failure: 'network' });
  });
});

describe('loadConfig', () => {
  it('pide la configuración a producción con la site key y la versión', async () => {
    fetchMock.mockResolvedValue(ok());

    const state = await loadConfig(options);

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://consents.doppio.cl/api/v1/config?site_key=pk_test',
    );
    expect(sentHeaders(0)).toEqual({ 'X-Consents-Library-Version': '1.2.3' });
    expect(state).toMatchObject({ status: 'ready', source: 'network', verified: true });
    expect(stored().verified).toBe(true);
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
