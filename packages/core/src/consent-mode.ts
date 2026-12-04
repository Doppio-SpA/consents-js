import type { ConsentSignalState, SiteConfig } from './config/types';
import type { Consent } from './consent/store';

const SIGNALS = [
  'ad_storage',
  'ad_user_data',
  'ad_personalization',
  'analytics_storage',
  'functionality_storage',
  'personalization_storage',
  'security_storage',
] as const;

/** Margen que Google espera la actualización antes de enviar datos. */
const WAIT_FOR_UPDATE_MS = 500;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function gtag(...args: unknown[]): void {
  window.dataLayer ??= [];
  window.gtag ??= function () {
    // Google solo reconoce el objeto `arguments`, no un arreglo.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments);
  };
  window.gtag(...args);
}

/** Debe ejecutarse de forma síncrona, antes de que cargue GTM o gtag. */
export function setDefaultConsentMode(): void {
  const defaults: Record<string, ConsentSignalState | number> = Object.fromEntries(
    SIGNALS.map((signal) => [signal, signal === 'security_storage' ? 'granted' : 'denied']),
  );
  gtag('consent', 'default', { ...defaults, wait_for_update: WAIT_FOR_UPDATE_MS });
}

export function updateConsentMode(config: SiteConfig, consent: Consent): void {
  const { signals } = config.banner.consent_mode;
  gtag(
    'consent',
    'update',
    Object.fromEntries(
      SIGNALS.map((signal) => {
        const category = signals[signal];
        return [signal, category && consent[category] ? 'granted' : 'denied'];
      }),
    ),
  );
}
