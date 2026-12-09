/** Respuesta firmada de `GET /api/v1/config`. */
export interface Envelope {
  payload: string;
  signature: string;
  key_id: string;
}

export interface Category {
  key: string;
  name: string;
  description: string;
  required: boolean;
  default_enabled: boolean;
}

export interface ScriptRule {
  category: string;
  name: string;
  provider: string;
  pattern: string;
  cookies?: string[] | null;
}

export type ConsentSignalState = 'granted' | 'denied';

/** Contenido del payload firmado, `schema` 1. */
export interface SiteConfig {
  schema: 1;
  signing: { key_ids: string[] };
  privacy_contact_email?: string | null;
  site: { domain: string; platform: string };
  banner: {
    version: number;
    published_at: string | null;
    policy_version: number | null;
    texts: Record<string, string>;
    categories: Category[];
    scripts: ScriptRule[];
    consent_mode: {
      signals: Record<string, string | null>;
      defaults: Record<string, ConsentSignalState>;
    };
    appearance: {
      position: string;
      primary_color: string;
      reopen_button: string;
      /** Una sola familia, que el sitio ya carga. Opcional. */
      font_family?: string | null;
    };
  };
  policy: {
    version: number;
    url: string | null;
    content: string | null;
    published_at: string | null;
    /** Respaldo: la plataforma lo entrega en la raíz de la configuración. */
    privacy_contact_email?: string | null;
  };
}
