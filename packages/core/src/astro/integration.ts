/// <reference types="node" />
import type { AstroIntegration } from 'astro';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { version } from '../version';

const VIRTUAL = 'virtual:doppio-consents';
/** Con la versión en el nombre, la caché del navegador no deja el sitio pegado a una antigua. */
const FILE = `vendor/consents-${version}.js`;

/**
 * Sirve la librería desde el propio sitio, en desarrollo y en el build, sin escribir en `public/`.
 * El script lo inserta el componente `DoppioConsents.astro`, que depende de esta integración.
 */
export default function doppioConsents(): AstroIntegration {
  const library = new URL('./consents.iife.js', import.meta.url);

  return {
    name: '@doppio-spa/consents',
    hooks: {
      'astro:config:setup': ({ config, updateConfig }) => {
        const src = `${config.base.replace(/\/*$/, '/')}${FILE}`;
        updateConfig({
          vite: {
            plugins: [
              {
                name: VIRTUAL,
                resolveId: (id: string) => (id === VIRTUAL ? `\0${VIRTUAL}` : undefined),
                load: (id: string) =>
                  id === `\0${VIRTUAL}` ? `export const src = ${JSON.stringify(src)};` : undefined,
              },
            ],
          },
        });
      },
      'astro:server:setup': ({ server }) => {
        server.middlewares.use((request, response, next) => {
          if (!request.url?.split('?')[0]?.endsWith(`/${FILE}`)) return next();
          response.setHeader('Content-Type', 'text/javascript; charset=utf-8');
          response.end(readFileSync(library));
        });
      },
      'astro:build:done': ({ dir }) => {
        mkdirSync(new URL('vendor/', dir), { recursive: true });
        copyFileSync(library, new URL(FILE, dir));
      },
    },
  };
}
