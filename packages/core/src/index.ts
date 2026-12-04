import { createActivator } from './blocking/activate';
import { installGuard, type Guard } from './blocking/guard';
import { DEFAULT_API_URL, loadConfig, type ConfigState } from './config/load';
import { cachedRules, toRules } from './config/rules';
import type { SiteConfig } from './config/types';
import { setDefaultConsentMode, updateConsentMode } from './consent-mode';
import { deleteCookies } from './consent/cookies';
import {
  consentFor,
  readDecision,
  REQUIRED_CATEGORY,
  writeDecision,
  type Consent,
} from './consent/store';
import { KEYRING } from './keys';
import { version } from './version';

export type { ConfigState, FailureReason } from './config/load';
export type { Category, ConsentSignalState, ScriptRule, SiteConfig } from './config/types';
export type { Consent } from './consent/store';

export interface InitOptions {
  /** Llave pública del sitio (`pk_…`). */
  siteKey: string;
  /** Solo para desarrollo; por defecto, la API de producción. */
  apiUrl?: string | undefined;
}

export type ChangeListener = (consent: Consent) => void;

export interface Consents {
  /** Versión de la librería, en formato X.Y.Z. */
  readonly version: string;
  /** Se resuelve cuando la configuración está cargada y la decisión guardada, aplicada. */
  readonly ready: Promise<ConfigState>;
  /** Carga la configuración del sitio. Solo la primera llamada tiene efecto. */
  init(options: InitOptions): Promise<ConfigState>;
  /** Indica si la categoría está concedida. Antes de `ready`, solo `necessary`. */
  get(category: string): boolean;
  getAll(): Consent;
  /**
   * Registra la decisión con las categorías aceptadas. Si retira alguna ya concedida, borra sus
   * cookies y recarga la página. Devuelve `false` si no hay configuración.
   */
  save(categories: string[]): boolean;
  /** Avisa cada vez que cambia lo concedido. Devuelve la función para dejar de escuchar. */
  on(event: 'change', listener: ChangeListener): () => void;
}

export interface Environment {
  reload(): void;
}

const NOTHING: Consent = Object.freeze({ [REQUIRED_CATEGORY]: true });

const granted = (consent: Consent): string[] => Object.keys(consent).filter((key) => consent[key]);

export function createConsents(
  environment: Environment = { reload: () => location.reload() },
): Consents {
  let resolve!: (state: ConfigState) => void;
  const ready = new Promise<ConfigState>((done) => (resolve = done));
  const listeners = new Set<ChangeListener>();
  let started = false;
  let config: SiteConfig | undefined;
  let consent = NOTHING;
  let guard: Guard | undefined;
  let activateScripts: (() => Promise<void>) | undefined;

  const get = (category: string): boolean => consent[category] === true;

  const apply = (current: SiteConfig, next: Consent): void => {
    const changed = granted(next).sort().join() !== granted(consent).sort().join();
    consent = next;
    updateConsentMode(current, next);
    if (!changed) return;

    for (const listener of listeners) {
      try {
        listener(next);
      } catch (error) {
        console.error(error);
      }
    }
  };

  const start = (state: ConfigState): void => {
    if (state.failure) console.warn(`[Doppio Consents] ${state.status}: ${state.failure}`);
    if (state.status === 'ready') {
      config = state.config;
      guard?.setRules(toRules(config.banner.scripts));
      apply(config, consentFor(config, readDecision()));
      void activateScripts?.();
    }
    resolve(state);
  };

  return Object.freeze({
    version,
    ready,
    get,
    getAll: () => consent,
    init({ siteKey, apiUrl = DEFAULT_API_URL }: InitOptions) {
      if (started) return ready;
      started = true;

      // Todo esto es síncrono: tiene que estar listo antes del siguiente script de la página.
      setDefaultConsentMode();
      guard = installGuard(get);
      guard.setRules(cachedRules(siteKey));
      activateScripts = createActivator(get, guard);

      const loading: Promise<ConfigState> = siteKey
        ? loadConfig({
            siteKey,
            apiUrl: apiUrl.replace(/\/+$/, ''),
            version,
            keyring: KEYRING,
            hostname: location.hostname,
          })
        : Promise.resolve({ status: 'closed', failure: 'missing_site_key' });
      void loading.then(start);

      return ready;
    },
    save(categories: string[]) {
      if (!config) return false;

      const next = consentFor(
        config,
        writeDecision(
          config,
          categories.filter((key) =>
            config?.banner.categories.some((category) => category.key === key),
          ),
        ),
      );
      const revoked = granted(consent).filter((key) => !next[key]);
      apply(config, next);

      if (revoked.length === 0) {
        void activateScripts?.();
        return true;
      }

      // Un script ya ejecutado no se puede deshacer: se limpian sus cookies y se recarga.
      deleteCookies(
        config.banner.scripts
          .filter((script) => revoked.includes(script.category))
          .flatMap((script) => script.cookies ?? []),
        location.hostname,
      );
      environment.reload();
      return true;
    },
    on(_event: 'change', listener: ChangeListener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  });
}

export const consents: Consents = createConsents();
