import { copyFileSync, readFileSync } from 'node:fs';
import { defineConfig, type Options } from 'tsup';

const readJson = <T>(path: string): T =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T;

const { version } = readJson<{ version: string }>('./package.json');
const e2e = process.env.CONSENTS_E2E === '1';

// Solo el build de e2e (en `dist-e2e`, que no se publica) confía en la llave de prueba.
function testKeys(): Record<string, string> {
  if (!e2e) return {};
  const fixture = readJson<{ publicKey: string; envelope: { key_id: string } }>(
    './test/fixtures/platform-config.json',
  );
  return { [fixture.envelope.key_id]: fixture.publicKey };
}

const define = { __VERSION__: JSON.stringify(version), __TEST_KEYS__: JSON.stringify(testKeys()) };
const outDir = e2e ? 'dist-e2e' : 'dist';

const esm: Options = { entry: { index: 'src/index.ts' }, format: ['esm'], dts: true, define };

const iife: Options = {
  entry: { consents: 'src/iife.ts' },
  outDir,
  format: ['iife'],
  platform: 'browser',
  target: 'es2022',
  minify: true,
  // El IIFE es autocontenido: incluye las dependencias.
  noExternal: [/.*/],
  define,
  outExtension: () => ({ js: '.iife.js' }),
  // El sitio publica el archivo con la versión en el nombre; el alias sin versión sirve al export.
  onSuccess: async () => {
    copyFileSync(`${outDir}/consents.iife.js`, `${outDir}/consents-${version}.js`);
  },
};

export default defineConfig(e2e ? [iife] : [esm, iife]);
