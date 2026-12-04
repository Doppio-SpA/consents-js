import { afterEach, describe, expect, it, vi } from 'vitest';
import pkg from '../package.json';
import { consents, createConsents } from '../src/index';
import { fixture } from './helpers';

afterEach(() => vi.restoreAllMocks());

describe('consents', () => {
  it('expone la versión del paquete', () => {
    expect(consents.version).toBe(pkg.version);
  });

  it('falla cerrado sin site key y sin llamar a la API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const state = await createConsents().init({ siteKey: '' });

    expect(state).toEqual({ status: 'closed', failure: 'missing_site_key' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('solo carga la configuración una vez', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const instance = createConsents();

    await Promise.all([instance.init({ siteKey: 'pk_a' }), instance.init({ siteKey: 'pk_b' })]);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    await expect(instance.ready).resolves.toMatchObject({ status: 'closed' });
  });

  it('se instala en window.DoppioConsents desde el entry IIFE', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    await import('../src/iife');

    expect(window.DoppioConsents).toBe(consents);
  });
});

describe('consentimiento', () => {
  it('aplica la decisión, avisa los cambios y recarga al retirar', async () => {
    localStorage.clear();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(fixture.envelope)));
    vi.spyOn(await import('../src/config/verify'), 'verifyEnvelope').mockResolvedValue({
      ok: true,
      verified: true,
      config: JSON.parse(fixture.envelope.payload),
    });
    const reload = vi.fn();
    const instance = createConsents({ reload });
    const listener = vi.fn();
    instance.on('change', listener);

    expect(instance.save(['analytics'])).toBe(false);
    await instance.init({ siteKey: 'pk_flow' });
    listener.mockClear();

    expect(instance.save(['analytics', 'inexistente'])).toBe(true);
    expect(instance.getAll()).toEqual({
      necessary: true,
      preferences: false,
      analytics: true,
      marketing: false,
    });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();

    instance.save([]);
    expect(instance.get('analytics')).toBe(false);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });
});
