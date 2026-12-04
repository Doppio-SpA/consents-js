/** `key_id` → llave pública Ed25519 en base64. */
export type Keyring = Readonly<Record<string, string>>;

declare const __TEST_KEYS__: Keyring;

/**
 * Llaves públicas de producción (consents.doppio.cl). Admite varias para rotar en dos pasos:
 * la nueva se publica aquí antes de que la plataforma empiece a firmar con ella.
 */
export const PRODUCTION_KEYS: Keyring = {};

// `__TEST_KEYS__` está vacío en el build publicado; solo el build de e2e agrega la llave de prueba.
export const KEYRING: Keyring = { ...PRODUCTION_KEYS, ...__TEST_KEYS__ };
