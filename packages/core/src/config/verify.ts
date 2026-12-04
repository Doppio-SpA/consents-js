import { verifyAsync } from '@noble/ed25519';
import type { Keyring } from '../keys';
import type { Envelope, SiteConfig } from './types';

export type RejectionReason =
  'malformed' | 'unknown_key' | 'bad_signature' | 'unsupported_schema' | 'domain_mismatch';

export type Verification =
  { ok: true; config: SiteConfig } | { ok: false; reason: RejectionReason };

const isObject = (value: unknown): value is Record<string, unknown> =>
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

const decodeBase64 = (text: string): Uint8Array =>
  Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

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

/**
 * Verifica la firma sobre los bytes exactos de `payload` y recién entonces lo decodifica.
 */
export async function verifyEnvelope(
  envelope: unknown,
  keyring: Keyring,
  hostname: string,
): Promise<Verification> {
  const reject = (reason: RejectionReason): Verification => ({ ok: false, reason });

  if (!isEnvelope(envelope)) return reject('malformed');

  const publicKey = Object.hasOwn(keyring, envelope.key_id) ? keyring[envelope.key_id] : undefined;
  if (publicKey === undefined) return reject('unknown_key');

  try {
    const valid = await verifyAsync(
      decodeBase64(envelope.signature),
      new TextEncoder().encode(envelope.payload),
      decodeBase64(publicKey),
      { zip215: false },
    );
    if (!valid) return reject('bad_signature');
  } catch {
    // Firma o llave con formato inválido, o navegador sin WebCrypto (contexto no seguro).
    return reject('bad_signature');
  }

  let config: unknown;
  try {
    config = JSON.parse(envelope.payload);
  } catch {
    return reject('malformed');
  }

  if (!isObject(config)) return reject('malformed');
  if (config.schema !== 1) return reject('unsupported_schema');
  if (!hasConfigShape(config)) return reject('malformed');

  const verified = config as unknown as SiteConfig;
  if (normalizeDomain(verified.site.domain) !== normalizeDomain(hostname)) {
    return reject('domain_mismatch');
  }

  return { ok: true, config: verified };
}
