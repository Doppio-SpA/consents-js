import type { Keyring } from '../keys';
import { checkSignature } from './signature';
import type { Envelope, SiteConfig } from './types';

export type RejectionReason =
  'malformed' | 'unknown_key' | 'bad_signature' | 'unsupported_schema' | 'domain_mismatch';

export type Verification =
  { ok: true; config: SiteConfig; verified: boolean } | { ok: false; reason: RejectionReason };

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function isEnvelope(value: unknown): value is Envelope {
  return (
    isObject(value) &&
    typeof value.payload === 'string' &&
    typeof value.signature === 'string' &&
    typeof value.key_id === 'string'
  );
}

/** Misma normalización que la plataforma, aplicada a un nombre de host. */
export function normalizeDomain(host: string): string {
  return host
    .toLowerCase()
    .replace(/\.+$/, '')
    .replace(/^www\./, '');
}

/** Comprueba solo lo que la librería necesita para no romperse. */
function hasConfigShape(value: Record<string, unknown>): boolean {
  const { signing, site, banner, policy } = value;
  if (!isObject(signing) || !isObject(site) || !isObject(banner) || !isObject(policy)) return false;

  const { texts, categories, scripts, consent_mode: mode, appearance } = banner;

  return (
    Array.isArray(signing.key_ids) &&
    typeof site.domain === 'string' &&
    typeof banner.version === 'number' &&
    isObject(texts) &&
    Array.isArray(categories) &&
    categories.every((category) => isObject(category) && typeof category.key === 'string') &&
    Array.isArray(scripts) &&
    isObject(mode) &&
    isObject(mode.signals) &&
    isObject(mode.defaults) &&
    isObject(appearance) &&
    typeof policy.version === 'number'
  );
}

/** Comprueba el `schema` y la forma de un payload ya decodificado. */
export function parseConfig(
  value: unknown,
): { ok: true; config: SiteConfig } | { ok: false; reason: 'malformed' | 'unsupported_schema' } {
  if (!isObject(value)) return { ok: false, reason: 'malformed' };
  if (value.schema !== 1) return { ok: false, reason: 'unsupported_schema' };
  if (!hasConfigShape(value)) return { ok: false, reason: 'malformed' };

  return { ok: true, config: value as unknown as SiteConfig };
}

/**
 * Verifica la firma sobre los bytes exactos de `payload` y recién entonces lo decodifica.
 *
 * Con `allowUnverified` (la respuesta vino por HTTPS desde la plataforma), un navegador sin Ed25519
 * acepta la configuración como no verificada. El `key_id`, el formato y el dominio se exigen igual.
 */
export async function verifyEnvelope(
  envelope: unknown,
  keyring: Keyring,
  hostname: string,
  allowUnverified = false,
): Promise<Verification> {
  const reject = (reason: RejectionReason): Verification => ({ ok: false, reason });

  if (!isEnvelope(envelope)) return reject('malformed');

  const publicKey = Object.hasOwn(keyring, envelope.key_id) ? keyring[envelope.key_id] : undefined;
  if (publicKey === undefined) return reject('unknown_key');

  const check = await checkSignature(envelope.signature, envelope.payload, publicKey);
  if (check === 'invalid' || (check === 'unsupported' && !allowUnverified)) {
    return reject('bad_signature');
  }

  let config: unknown;
  try {
    config = JSON.parse(envelope.payload);
  } catch {
    return reject('malformed');
  }

  const parsed = parseConfig(config);
  if (!parsed.ok) return reject(parsed.reason);
  if (normalizeDomain(parsed.config.site.domain) !== normalizeDomain(hostname)) {
    return reject('domain_mismatch');
  }

  return { ok: true, config: parsed.config, verified: check === 'valid' };
}
