// @ts-check
import consents from '@doppio-spa/consents/astro';
import pkg from '@doppio-spa/consents/package.json' with { type: 'json' };
import { defineConfig } from 'astro/config';
import { copyFileSync } from 'node:fs';

// Los e2e confían en llaves de prueba: reemplazan la copia publicada por la compilada para ellos.
/** @type {import('astro').AstroIntegration} */
const testBuild = {
  name: 'e2e-build',
  hooks: {
    'astro:build:done': ({ dir }) =>
      copyFileSync(
        new URL('../../packages/core/dist-e2e/consents.iife.js', import.meta.url),
        new URL(`vendor/consents-${pkg.version}.js`, dir),
      ),
  },
};

// https://astro.build/config
export default defineConfig({
  integrations: [consents(), ...(process.env.CONSENTS_E2E === '1' ? [testBuild] : [])],
});
