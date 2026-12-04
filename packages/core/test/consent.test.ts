import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SiteConfig } from '../src/config/types';
import { setDefaultConsentMode, updateConsentMode } from '../src/consent-mode';
import { deleteCookies } from '../src/consent/cookies';
import { consentFor, COOKIE_NAME, readDecision, writeDecision } from '../src/consent/store';
import { fixture } from './helpers';

const config = JSON.parse(fixture.envelope.payload) as SiteConfig;
const calls = () => (window.dataLayer ?? []).map((args) => Array.from(args as IArguments));

beforeEach(() => {
  deleteCookies([COOKIE_NAME, '_a', '_b'], location.hostname);
  delete window.dataLayer;
  delete window.gtag;
});

describe('decisión guardada', () => {
  it('sin decisión solo concede la categoría obligatoria', () => {
    expect(consentFor(config, readDecision())).toEqual({
      necessary: true,
      preferences: false,
      analytics: false,
      marketing: false,
    });
  });

  it('se guarda en una cookie sin datos que identifiquen a la persona', () => {
    writeDecision(config, ['analytics']);

    expect(readDecision()).toEqual({
      policy: 1,
      known: ['analytics', 'marketing', 'necessary', 'preferences'],
      accepted: ['analytics'],
    });
    expect(consentFor(config, readDecision()).analytics).toBe(true);
  });

  it.each([
    ['la versión de la política', { ...config, policy: { ...config.policy, version: 2 } }],
    [
      'las categorías',
      { ...config, banner: { ...config.banner, categories: config.banner.categories.slice(0, 3) } },
    ],
  ])('deja de valer si cambia %s', (_case, changed) => {
    const decision = writeDecision(config, ['analytics']);

    expect(consentFor(changed, decision).analytics).toBe(false);
  });

  it.each(['basura', '%', encodeURIComponent('{"policy":"1"}'), 'null'])(
    'ignora la cookie corrupta %s',
    (value) => {
      document.cookie = `${COOKIE_NAME}=${value}; Path=/`;

      expect(readDecision()).toBeNull();
    },
  );

  it('borra solo las cookies indicadas', () => {
    document.cookie = '_a=1; Path=/';
    document.cookie = '_b=1; Path=/';

    deleteCookies(['_a'], location.hostname);

    expect(document.cookie).toBe('_b=1');
  });
});

describe('Consent Mode', () => {
  it('parte denegado salvo seguridad', () => {
    setDefaultConsentMode();

    expect(calls()[0]).toEqual([
      'consent',
      'default',
      expect.objectContaining({
        analytics_storage: 'denied',
        functionality_storage: 'denied',
        security_storage: 'granted',
        wait_for_update: 500,
      }),
    ]);
  });

  it('actualiza las señales según el mapeo', () => {
    updateConsentMode(config, consentFor(config, writeDecision(config, ['marketing'])));

    expect(calls()[0]?.[2]).toEqual({
      ad_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'granted',
      analytics_storage: 'denied',
      functionality_storage: 'denied',
      personalization_storage: 'denied',
      security_storage: 'granted',
    });
  });

  it('respeta un gtag ya definido por el sitio', () => {
    window.gtag = vi.fn();

    setDefaultConsentMode();

    expect(window.gtag).toHaveBeenCalledWith('consent', 'default', expect.anything());
  });
});
