import type { Keyring } from '../keys';
import { readCache, writeCache } from './cache';
import type { SiteConfig } from './types';
import { verifyEnvelope, type RejectionReason } from './verify';

export const DEFAULT_API_URL = 'https://consents.doppio.cl/api/v1';
const TIMEOUT_MS = 5000;

/** Por qué no se pudo usar la respuesta de la API. */
export type FailureReason = RejectionReason | 'missing_site_key' | 'network' | 'http';

export type ConfigState =
  | {
      status: 'ready';
      config: SiteConfig;
      /** `cache` indica la última configuración válida: la API falló. */
      source: 'network' | 'cache';
      failure?: FailureReason;
    }
  /** Sin configuración válida: todo lo no esencial queda bloqueado y no hay banner. */
  | { status: 'closed'; failure: FailureReason };

export interface LoadOptions {
  siteKey: string;
  apiUrl: string;
  version: string;
  keyring: Keyring;
  hostname: string;
}

export async function loadConfig(options: LoadOptions): Promise<ConfigState> {
  const { siteKey, apiUrl, version, keyring, hostname } = options;

  // La copia guardada se vuelve a verificar: pudo alterarse, o su llave pudo retirarse.
  const cached = readCache(siteKey);
  const checked = cached && (await verifyEnvelope(cached.envelope, keyring, hostname));
  const lastValid = cached && checked?.ok ? { config: checked.config, etag: cached.etag } : null;

  const fallback = (failure: FailureReason): ConfigState =>
    lastValid
      ? { status: 'ready', config: lastValid.config, source: 'cache', failure }
      : { status: 'closed', failure };

  const headers: Record<string, string> = { 'X-Consents-Library-Version': version };
  if (lastValid?.etag) headers['If-None-Match'] = lastValid.etag;

  let response: Response;
  let body: unknown;
  try {
    response = await fetch(`${apiUrl}/config?site_key=${encodeURIComponent(siteKey)}`, {
      headers,
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 304 && lastValid) {
      return { status: 'ready', config: lastValid.config, source: 'network' };
    }
    if (response.status !== 200) return fallback('http');
    body = await response.json();
  } catch {
    return fallback('network');
  }

  const result = await verifyEnvelope(body, keyring, hostname);
  if (!result.ok) return fallback(result.reason);

  const { payload, signature, key_id } = body as {
    payload: string;
    signature: string;
    key_id: string;
  };
  writeCache(siteKey, {
    envelope: { payload, signature, key_id },
    etag: response.headers.get('ETag'),
  });

  return { status: 'ready', config: result.config, source: 'network' };
}
