import { isEnvelope } from './verify';
import type { Envelope } from './types';

export interface CachedResponse {
  envelope: Envelope;
  etag: string | null;
  /** La firma se comprobó. `false` en navegadores sin Ed25519. */
  verified: boolean;
}

const storageKey = (siteKey: string): string => `doppio-consents:config:${siteKey}`;

// localStorage puede no existir o lanzar (modo privado, cuota, almacenamiento bloqueado).
export function readCache(siteKey: string): CachedResponse | null {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey(siteKey)) ?? 'null') as unknown;
    const cached = value as Partial<CachedResponse> | null;
    if (!isEnvelope(cached?.envelope)) return null;

    return {
      envelope: cached.envelope,
      etag: typeof cached.etag === 'string' ? cached.etag : null,
      verified: cached.verified === true,
    };
  } catch {
    return null;
  }
}

export function writeCache(siteKey: string, response: CachedResponse): void {
  // Una configuración no verificada nunca reemplaza a una verificada.
  if (!response.verified && readCache(siteKey)?.verified) return;

  try {
    localStorage.setItem(storageKey(siteKey), JSON.stringify(response));
  } catch {
    // Sin caché la librería sigue funcionando mientras la API responda.
  }
}
