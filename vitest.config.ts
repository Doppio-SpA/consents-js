import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(readFileSync('packages/core/package.json', 'utf8')) as {
  version: string;
};

export default defineConfig({
  define: { __VERSION__: JSON.stringify(version) },
  test: {
    environment: 'happy-dom',
    include: ['packages/*/test/**/*.test.ts'],
  },
});
