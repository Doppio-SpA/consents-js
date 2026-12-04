// El sitio sirve la librería desde su propio dominio, nunca desde un CDN.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { version } = JSON.parse(
  readFileSync(require.resolve('@doppio/consents/package.json'), 'utf8'),
);
const target = new URL('../public/vendor/', import.meta.url);

mkdirSync(target, { recursive: true });
copyFileSync(require.resolve('@doppio/consents/iife'), new URL(`consents-${version}.js`, target));
