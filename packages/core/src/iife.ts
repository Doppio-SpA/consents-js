import { consents, type Consents } from './index';

declare global {
  interface Window {
    DoppioConsents?: Consents;
  }
}

// La primera instalación gana: cargar el script dos veces no la reemplaza.
if (!window.DoppioConsents) {
  window.DoppioConsents = consents;

  // `currentScript` solo existe mientras el script se ejecuta de forma síncrona.
  const { siteKey = '', apiUrl } =
    (document.currentScript as HTMLScriptElement | null)?.dataset ?? {};
  void consents.init({ siteKey, apiUrl: apiUrl || undefined });
}
