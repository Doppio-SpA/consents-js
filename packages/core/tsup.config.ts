import { copyFileSync, readFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};
const define = { __VERSION__: JSON.stringify(version) };

export default defineConfig([
  {
    entry: { index: 'src/index.ts' },
    format: ['esm'],
    dts: true,
    define,
  },
  {
    entry: { consents: 'src/iife.ts' },
    format: ['iife'],
    platform: 'browser',
    target: 'es2022',
    minify: true,
    define,
    outExtension: () => ({ js: '.iife.js' }),
    // El sitio publica el archivo con la versión en el nombre; el alias sin versión sirve al export.
    onSuccess: async () => {
      copyFileSync('dist/consents.iife.js', `dist/consents-${version}.js`);
    },
  },
]);
