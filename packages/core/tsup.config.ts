import { copyFileSync, readFileSync, rmSync } from 'node:fs';
import { defineConfig, type Options } from 'tsup';
import { compactStyles } from './compact-styles';
import { e2eKey } from '../../e2e/signing-key';

const readJson = <T>(path: string): T =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T;

const { version } = readJson<{ version: string }>('./package.json');
const e2e = process.env.CONSENTS_E2E === '1';

// Solo el build de e2e (en `dist-e2e`, que no se publica) confía en la llave de prueba.
async function testKeys(): Promise<Record<string, string>> {
  if (!e2e) return {};
  const signer = await e2eKey();
  const fixture = readJson<{ publicKey: string; envelope: { key_id: string } }>(
    './test/fixtures/platform-config.json',
  );
  return { [fixture.envelope.key_id]: fixture.publicKey, [signer.keyId]: signer.publicKey };
}

const outDir = e2e ? 'dist-e2e' : 'dist';

export default defineConfig(async () => {
  // Que no se publiquen archivos de versiones anteriores. Se limpia aquí y no con `clean`, porque
  // las dos compilaciones corren en paralelo sobre la misma carpeta.
  rmSync(new URL(`./${outDir}`, import.meta.url), { recursive: true, force: true });

  const define = {
    __VERSION__: JSON.stringify(version),
    __TEST_KEYS__: JSON.stringify(await testKeys()),
  };

  const esbuildPlugins = [compactStyles];
  const esm: Options = {
    entry: {
      index: 'src/index.ts',
      astro: 'src/astro/integration.ts',
      'astro-client': 'src/astro/client.ts',
    },
    format: ['esm'],
    dts: true,
    define,
    esbuildPlugins,
  };

  const iife: Options = {
    entry: { consents: 'src/iife.ts' },
    outDir,
    format: ['iife'],
    platform: 'browser',
    target: 'es2022',
    minify: true,
    define,
    esbuildPlugins,
    outExtension: () => ({ js: '.iife.js' }),
    // El sitio publica el archivo con la versión en el nombre; el alias sin versión sirve al export.
    onSuccess: async () => {
      copyFileSync(`${outDir}/consents.iife.js`, `${outDir}/consents-${version}.js`);
    },
  };

  return e2e ? [iife] : [esm, iife];
});
