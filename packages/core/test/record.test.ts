import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteCookies, readCookie } from '../src/consent/cookies';
import { createRecorder, ID_COOKIE_NAME } from '../src/consent/record';

const key = 'doppio-consents:pending:pk_test';
const api = 'https://consents.doppio.cl/api/v1';
const url = `${api}/consents?site_key=pk_test`;
const fetchMock = vi.fn<typeof fetch>();
const reply = (status: number, headers: Record<string, string> = {}) =>
  Promise.resolve(new Response('{}', { status, headers }));
const bodies = () => fetchMock.mock.calls.map((call) => JSON.parse(String(call[1]?.body)));
const pending = () => JSON.parse(localStorage.getItem(key) ?? '{"items":[]}').items as unknown[];

beforeEach(() => {
  localStorage.clear();
  deleteCookies([ID_COOKIE_NAME], location.hostname);
  fetchMock.mockReset().mockImplementation(() => reply(201));
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('registro de consentimiento', () => {
  it('envía solo los campos del contrato, con keepalive', async () => {
    await createRecorder(url, 'pk_test').record(3, ['necessary', 'analytics']);

    const [sentTo, init] = fetchMock.mock.calls[0] ?? [];
    expect(sentTo).toBe(url);
    expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'omit' });
    expect(bodies()[0]).toEqual({
      anonymous_id: readCookie(ID_COOKIE_NAME),
      policy_version: 3,
      categories: ['necessary', 'analytics'],
    });
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('no crea el identificador antes de decidir y lo reutiliza después', async () => {
    const recorder = createRecorder(url, 'pk_test');
    await recorder.flush();
    expect(readCookie(ID_COOKIE_NAME)).toBeNull();

    await recorder.record(1, ['necessary']);
    await recorder.record(1, ['necessary']);

    expect(bodies()[0].anonymous_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(bodies()[1].anonymous_id).toBe(bodies()[0].anonymous_id);
  });

  it('genera un UUID v4 cuando randomUUID no está disponible (contexto no seguro)', async () => {
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    vi.stubGlobal('crypto', { getRandomValues });
    const recorder = createRecorder(url, 'pk_test');

    await recorder.record(1, ['necessary']);
    await recorder.record(1, ['necessary']);

    const id = bodies()[0].anonymous_id;
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(readCookie(ID_COOKIE_NAME)).toBe(id);
    expect(bodies()[1].anonymous_id).toBe(id);
  });

  it.each([
    ['sin red', () => Promise.reject(new TypeError('offline'))],
    ['con error del servidor', () => reply(503)],
    ['con el sitio inactivo', () => reply(403)],
  ])('conserva el registro %s y lo reenvía después, en orden', async (_case, failure) => {
    fetchMock.mockImplementation(failure);
    const recorder = createRecorder(url, 'pk_test');
    await recorder.record(1, ['necessary']);
    await recorder.record(1, ['necessary', 'analytics']);
    expect(pending()).toHaveLength(2);

    fetchMock.mockClear().mockImplementation(() => reply(201));
    await createRecorder(url, 'pk_test').flush();

    expect(bodies().map((body) => body.categories.length)).toEqual([1, 2]);
    expect(pending()).toHaveLength(0);
  });

  it('descarta lo que la plataforma rechaza y sigue con lo demás', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('offline')));
    const recorder = createRecorder(url, 'pk_test');
    await recorder.record(1, ['necessary']);

    fetchMock.mockImplementationOnce(() => reply(422));
    await recorder.record(2, ['necessary']);

    expect(bodies().map((body) => body.policy_version)).toEqual([1, 1, 2]);
    expect(pending()).toHaveLength(0);
  });

  it('respeta Retry-After ante un 429', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementationOnce(() => reply(429, { 'Retry-After': '120' }));
    const recorder = createRecorder(url, 'pk_test');
    await recorder.record(1, ['necessary']);

    vi.advanceTimersByTime(119_000);
    await recorder.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(2_000);
    await recorder.flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(pending()).toHaveLength(0);
  });

  it('limita la cola a los 20 más recientes', async () => {
    fetchMock.mockImplementation(() => reply(500));
    const recorder = createRecorder(url, 'pk_test');

    for (let version = 1; version <= 25; version++) await recorder.record(version, ['necessary']);

    expect(pending()).toHaveLength(20);
    expect(pending()[0]).toMatchObject({ policy_version: 6 });
  });

  it('envía aunque localStorage esté bloqueado', async () => {
    const blocked = () => {
      throw new DOMException('SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });

    await createRecorder(url, 'pk_test').record(1, ['necessary']);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
