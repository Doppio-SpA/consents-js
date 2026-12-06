import { defineArsopForm } from './arsop/form';
import { createActivator } from './blocking/activate';
import { createEmbeds, type Embeds } from './blocking/embeds';
import { installGuard, type Guard } from './blocking/guard';
import { readEmbedded, type EmbeddedSettings } from './config/embedded';
import { DEFAULT_API_URL, loadConfig, type ConfigState } from './config/load';
import { cachedRules, toRules } from './config/rules';
import type { SiteConfig } from './config/types';
import { setDefaultConsentMode, updateConsentMode } from './consent-mode';
import { deleteCookies } from './consent/cookies';
import { createRecorder, type Recorder } from './consent/record';
import {
  consentFor,
  isCurrent,
  readDecision,
  REQUIRED_CATEGORY,
  writeDecision,
  type Consent,
} from './consent/store';
import { domReady } from './dom';
import { KEYRING } from './keys';
import { definePolicy } from './policy/element';
import { createBanner, type Banner } from './ui/banner';
import { version } from './version';

export type { EmbeddedSettings } from './config/embedded';
export type { ConfigState, FailureReason } from './config/load';
export type { Category, ConsentSignalState, ScriptRule, SiteConfig } from './config/types';
export type { Consent } from './consent/store';

export type InitOptions =
  | {
      /** Llave pública del sitio (`pk_…`). */
      siteKey: string;
      /** Solo para desarrollo; por defecto, la API de producción. */
      apiUrl?: string | undefined;
      embedded?: undefined;
    }
  /** Modo embebido: el sitio entrega la configuración y recibe los envíos. */
  | { embedded: EmbeddedSettings; siteKey?: undefined; apiUrl?: undefined };

export type ChangeListener = (consent: Consent) => void;

export interface Consents {
  /** Versión de la librería, en formato X.Y.Z. */
  readonly version: string;
  /** Se resuelve cuando la configuración está cargada y la decisión guardada, aplicada. */
  readonly ready: Promise<ConfigState>;
  /**
   * Carga la configuración del sitio. Solo la primera llamada tiene efecto. En modo embebido, la
   * configuración y la decisión guardada quedan aplicadas antes de que retorne.
   */
  init(options: InitOptions): Promise<ConfigState>;
  /** Indica si la categoría está concedida. Antes de `ready`, solo `necessary`. */
  get(category: string): boolean;
  getAll(): Consent;
  /**
   * Registra la decisión con las categorías aceptadas y la envía a la plataforma. Si retira alguna
   * ya concedida, borra sus cookies y recarga la página. Devuelve `false` si no hay configuración.
   */
  save(categories: string[]): boolean;
  /** Abre el panel de preferencias. Antes de `ready`, se abre apenas haya configuración. */
  openPreferences(): void;
  /** Avisa cada vez que cambia lo concedido. Devuelve la función para dejar de escuchar. */
  on(event: 'change', listener: ChangeListener): () => void;
}

export interface Environment {
  reload(): void;
}

/** Cuánto se espera el registro antes de recargar al retirar el consentimiento. */
const RELOAD_WAIT_MS = 1500;
// Atributo (HTML a mano) o clase (WordPress, Elementor y menús solo permiten clases).
const OPEN_PREFERENCES_SELECTOR = '[data-consents-open], .consents-open';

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

  let banner: Banner | undefined;
  let openRequested = false;
  let recorder: Recorder | undefined;
  let embeds: Embeds | undefined;
  // La decisión de esta página vale aunque el navegador no haya guardado la cookie.
  let decided = false;

  const get = (category: string): boolean => consent[category] === true;

  const openPreferences = (): void => {
    if (banner) banner.openPreferences();
    else openRequested = true;
  };

  const mountBanner = async (current: SiteConfig): Promise<void> => {
    await domReady();
    banner = createBanner(current, {
      getConsent: () => consent,
      isDecided: () => decided,
      save: (categories) => void save(categories),
    });
    if (openRequested) banner.openPreferences();
  };

  const save = (categories: string[]): boolean => {
    if (!config) return false;

    const known = config.banner.categories.map((category) => category.key);
    const accepted = categories.filter((key) => known.includes(key));
    const next = consentFor(config, writeDecision(config, accepted));
    const revoked = granted(consent).filter((key) => !next[key]);
    decided = true;
    apply(config, next);
    banner?.refresh();
    const sent = recorder?.record(config.policy.version, granted(next)) ?? Promise.resolve();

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
    // Se espera un momento el envío: recargar antes perdería la respuesta y lo duplicaría.
    const timeout = new Promise<void>((done) => setTimeout(done, RELOAD_WAIT_MS));
    void Promise.race([sent, timeout]).then(() => environment.reload());
    return true;
  };

  const apply = (current: SiteConfig, next: Consent): void => {
    const changed = granted(next).sort().join() !== granted(consent).sort().join();
    consent = next;
    updateConsentMode(current, next);
    embeds?.refresh();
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
      const decision = readDecision();
      decided = decision !== null && isCurrent(decision, config);
      apply(config, consentFor(config, decision));
      void activateScripts?.();
      void mountBanner(config);
      // Aceptar desde un aviso es una decisión: lo ya concedido más esa categoría.
      void embeds?.configure(config, (category) => void save([...granted(consent), category]));
    }
    resolve(state);
  };

  const startEmbedded = (settings: EmbeddedSettings): void => {
    const { state, consentsUrl, arsopUrl } = readEmbedded(settings);
    if (consentsUrl) recorder = createRecorder(consentsUrl, 'embedded');
    if (arsopUrl) defineArsopForm({ url: arsopUrl, siteMessages: true, ready });
    definePolicy(ready);
    // Sin esperas: las reglas y la decisión rigen antes del siguiente script de la página.
    start(state);
    void recorder?.flush();
  };

  const startRemote = (siteKey: string, apiUrl = DEFAULT_API_URL): void => {
    guard?.setRules(cachedRules(siteKey));

    const baseUrl = apiUrl.replace(/\/+$/, '');
    if (siteKey) {
      const query = `?site_key=${encodeURIComponent(siteKey)}`;
      recorder = createRecorder(`${baseUrl}/consents${query}`, siteKey);
      defineArsopForm({ url: `${baseUrl}/arsop/requests${query}`, siteMessages: false, ready });
      definePolicy(ready);
    }

    const loading: Promise<ConfigState> = siteKey
      ? loadConfig({
          siteKey,
          apiUrl: baseUrl,
          version,
          keyring: KEYRING,
          hostname: location.hostname,
        })
      : Promise.resolve({ status: 'closed', failure: 'missing_site_key' });
    void loading.then((state) => {
      start(state);
      // Reenvía lo que haya quedado pendiente de visitas anteriores.
      void recorder?.flush();
    });
  };

  return Object.freeze({
    version,
    ready,
    get,
    getAll: () => consent,
    init(options: InitOptions) {
      if (started) return ready;
      started = true;

      // Todo esto es síncrono: tiene que estar listo antes del siguiente script de la página.
      setDefaultConsentMode();
      guard = installGuard(get);
      activateScripts = createActivator(get, guard);
      embeds = createEmbeds(get);
      document.addEventListener('click', (event) => {
        const target =
          event.target instanceof Element && event.target.closest(OPEN_PREFERENCES_SELECTOR);
        if (!target) return;
        event.preventDefault();
        openPreferences();
      });

      if (options.embedded !== undefined) startEmbedded(options.embedded);
      else startRemote(options.siteKey, options.apiUrl);

      return ready;
    },
    save,
    openPreferences,
    on(_event: 'change', listener: ChangeListener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  });
}

export const consents: Consents = createConsents();
