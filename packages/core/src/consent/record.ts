import { readCookie, writeCookie } from './cookies';

export const ID_COOKIE_NAME = 'doppio_consent_id';
const QUEUE_LIMIT = 20;
const DEFAULT_RETRY_SECONDS = 60;
/** La plataforma rechaza estos envíos por su contenido: repetirlos no cambia nada. */
const REJECTED = [400, 413, 422];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Exactamente los campos que admite `POST /api/v1/consents`. */
export interface ConsentRecord {
  anonymous_id: string;
  policy_version: number;
  categories: string[];
}

export interface Recorder {
  record(policyVersion: number, categories: string[]): Promise<void>;
  /** Envía lo pendiente, en orden. Nunca falla. */
  flush(): Promise<void>;
}

interface Queue {
  retryAt: number;
  items: ConsentRecord[];
}

/** UUID v4. `randomUUID` solo existe en contextos seguros; `getRandomValues`, en todos. */
function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, (byte, index) => {
    // Los bytes 6 y 8 llevan la versión (4) y la variante (10xx).
    if (index === 6) byte = (byte & 0x0f) | 0x40;
    if (index === 8) byte = (byte & 0x3f) | 0x80;
    return byte.toString(16).padStart(2, '0');
  }).join('');

  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

/** Identificador aleatorio del navegador; se renueva con cada decisión. */
export function anonymousId(): string {
  const saved = readCookie(ID_COOKIE_NAME);
  const id = saved && UUID.test(saved) ? saved : uuid();
  writeCookie(ID_COOKIE_NAME, id);

  return id;
}

/** `queueId` separa en localStorage la cola de cada sitio o modo. */
export function createRecorder(url: string, queueId: string): Recorder {
  const storageKey = `doppio-consents:pending:${queueId}`;
  // Copia en memoria por si localStorage no está disponible.
  let memory: Queue = { retryAt: 0, items: [] };
  let sending: Promise<void> | undefined;

  const read = (): Queue => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored === null) return { retryAt: 0, items: [] };
      const queue = JSON.parse(stored) as Queue;
      return Array.isArray(queue.items) ? queue : { retryAt: 0, items: [] };
    } catch {
      return memory;
    }
  };

  const write = (queue: Queue): void => {
    memory = queue;
    try {
      if (queue.items.length === 0) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(queue));
    } catch {
      // Queda solo en memoria.
    }
  };

  const remove = (sent: ConsentRecord): void => {
    const { items } = read();
    const index = items.findIndex((item) => JSON.stringify(item) === JSON.stringify(sent));
    if (index >= 0) items.splice(index, 1);
    write({ retryAt: 0, items });
  };

  /** Devuelve `false` cuando hay que dejar de intentar por ahora. */
  const send = async (item: ConsentRecord): Promise<boolean> => {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
        credentials: 'omit',
        // El envío sobrevive si la persona navega o la página se recarga.
        keepalive: true,
      });
    } catch {
      return false;
    }

    if (response.status === 201) {
      remove(item);
      return true;
    }
    if (REJECTED.includes(response.status)) {
      console.warn(`[Doppio Consents] la plataforma rechazó un registro (${response.status})`);
      remove(item);
      return true;
    }
    if (response.status === 429) {
      // El navegador puede no exponer la cabecera: hay un plazo por defecto.
      const seconds = Number(response.headers.get('Retry-After')) || DEFAULT_RETRY_SECONDS;
      write({ ...read(), retryAt: Date.now() + seconds * 1000 });
    }
    return false;
  };

  const drain = async (): Promise<void> => {
    for (;;) {
      const { items, retryAt } = read();
      const next = items[0];
      if (!next || Date.now() < retryAt || !(await send(next))) return;
    }
  };

  const flush = (): Promise<void> => {
    sending ??= drain().finally(() => (sending = undefined));
    return sending;
  };

  return {
    record(policyVersion, categories) {
      const item = { anonymous_id: anonymousId(), policy_version: policyVersion, categories };
      const queue = read();
      // Se guarda antes de enviar: si la página se cierra, no se pierde.
      write({ ...queue, items: [...queue.items, item].slice(-QUEUE_LIMIT) });
      return flush();
    },
    flush,
  };
}
