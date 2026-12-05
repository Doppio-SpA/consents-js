import type { Consents } from '../index';

export type { Category, ChangeListener, ConfigState, Consent, Consents } from '../index';

declare global {
  interface Window {
    DoppioConsents?: Consents;
  }
}

/**
 * La instancia que instaló `<DoppioConsents />`. Importar `consents` desde `@doppio-spa/consents`
 * crearía una segunda, sin configuración. Solo para el navegador.
 */
export function getConsents(): Consents {
  const consents = window.DoppioConsents;
  if (!consents) {
    throw new Error('[Doppio Consents] Falta <DoppioConsents /> al inicio del <head>.');
  }
  return consents;
}
