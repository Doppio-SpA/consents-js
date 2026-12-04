// El sitio sirve la librería desde su propio dominio, nunca desde un CDN.
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const manifest = require.resolve('@doppio/consents/package.json');
const { version } = JSON.parse(readFileSync(manifest, 'utf8'));
const source =
  process.env.CONSENTS_E2E === '1'
    ? join(dirname(manifest), 'dist-e2e/consents.iife.js')
    : require.resolve('@doppio/consents/iife');
const target = new URL('../public/vendor/', import.meta.url);

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
copyFileSync(source, new URL(`consents-${version}.js`, target));
