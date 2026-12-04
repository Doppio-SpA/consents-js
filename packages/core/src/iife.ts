import { consents, type Consents } from './index';

declare global {
  interface Window {
    consents?: Consents;
  }
}

// La primera instalación gana: cargar el script dos veces no la reemplaza.
window.consents ??= consents;
