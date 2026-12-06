import { consents, type Consents, type EmbeddedSettings } from './index';

declare global {
  interface Window {
    DoppioConsents?: Consents;
  }
}

/** Lee el JSON que el sitio escribió antes de este script. Si no se puede, falla cerrado. */
function readSettings(id: string): EmbeddedSettings {
  const element = document.getElementById(id);
  try {
    if (element instanceof HTMLScriptElement && element.type === 'application/json') {
      return JSON.parse(element.text) as EmbeddedSettings;
    }
  } catch {
    // Se informa como configuración ausente.
  }
  return { config: null, endpoints: { consents: '', arsop: '' } };
}

// La primera instalación gana: cargar el script dos veces no la reemplaza.
if (!window.DoppioConsents) {
  window.DoppioConsents = consents;

  // `currentScript` solo existe mientras el script se ejecuta de forma síncrona.
  const {
    settings,
    siteKey = '',
    apiUrl,
  } = (document.currentScript as HTMLScriptElement | null)?.dataset ?? {};
  void consents.init(
    settings === undefined
      ? { siteKey, apiUrl: apiUrl || undefined }
      : { embedded: readSettings(settings) },
  );
}
