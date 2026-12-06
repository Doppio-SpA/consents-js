import type { ConfigState } from './load';
import type { SiteConfig } from './types';
import { isObject, parseConfig } from './verify';

/** Lo que entrega un sitio que ya obtuvo y verificó la configuración (el plugin de WordPress). */
export interface EmbeddedSettings {
  /** Ya verificada por el sitio; `null` para fallar cerrado. */
  config: SiteConfig | null;
  /** URL completas del propio sitio: se usan tal cual. */
  endpoints: { consents: string; arsop: string };
}

const url = (value: unknown): string => (typeof value === 'string' ? value : '');

/**
 * Los datos vienen de un JSON escrito en la página: nada se da por supuesto. Sin dónde registrar las
 * decisiones, la configuración no sirve.
 */
export function readEmbedded(settings: unknown): {
  state: ConfigState;
  consentsUrl: string;
  arsopUrl: string;
} {
  const { config, endpoints } = isObject(settings) ? settings : {};
  const { consents, arsop } = isObject(endpoints) ? endpoints : {};
  const consentsUrl = url(consents);

  const load = (): ConfigState => {
    if (config === null || config === undefined) {
      return { status: 'closed', failure: 'missing_config' };
    }
    const parsed = parseConfig(config);
    if (!parsed.ok) return { status: 'closed', failure: parsed.reason };
    if (!consentsUrl) return { status: 'closed', failure: 'malformed' };

    return { status: 'ready', config: parsed.config, source: 'embedded', verified: true };
  };

  return { state: load(), consentsUrl, arsopUrl: url(arsop) };
}
