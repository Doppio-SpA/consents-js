import { version } from './version';

export interface Consents {
  /** Versión de la librería, en formato X.Y.Z. */
  readonly version: string;
}

export const consents: Consents = Object.freeze({ version });
