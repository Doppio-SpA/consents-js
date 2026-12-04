import { DEFAULT_API_URL, loadConfig, type ConfigState } from './config/load';
import { KEYRING } from './keys';
import { version } from './version';

export type { ConfigState, FailureReason } from './config/load';
export type { Category, ConsentSignalState, ScriptRule, SiteConfig } from './config/types';

export interface InitOptions {
  /** Llave pública del sitio (`pk_…`). */
  siteKey: string;
  /** Solo para desarrollo; por defecto, la API de producción. */
  apiUrl?: string | undefined;
}

export interface Consents {
  /** Versión de la librería, en formato X.Y.Z. */
  readonly version: string;
  /** Se resuelve cuando `init` termina de cargar la configuración. */
  readonly ready: Promise<ConfigState>;
  /** Carga la configuración del sitio. Solo la primera llamada tiene efecto. */
  init(options: InitOptions): Promise<ConfigState>;
}

export function createConsents(): Consents {
  let resolve!: (state: ConfigState) => void;
  const ready = new Promise<ConfigState>((done) => (resolve = done));
  let started = false;

  return Object.freeze({
    version,
    ready,
    init({ siteKey, apiUrl = DEFAULT_API_URL }: InitOptions) {
      if (!started) {
        started = true;
        const loading: Promise<ConfigState> = siteKey
          ? loadConfig({
              siteKey,
              apiUrl: apiUrl.replace(/\/+$/, ''),
              version,
              keyring: KEYRING,
              hostname: location.hostname,
            })
          : Promise.resolve({ status: 'closed', failure: 'missing_site_key' });

        void loading.then((state) => {
          if (state.failure) console.warn(`[Doppio Consents] ${state.status}: ${state.failure}`);
          resolve(state);
        });
      }

      return ready;
    },
  });
}

export const consents: Consents = createConsents();
