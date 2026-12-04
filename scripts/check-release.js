// Impide publicar una versión que rechazaría toda configuración real.
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../packages/core/src/keys.ts', import.meta.url), 'utf8');
const keyring = /PRODUCTION_KEYS: Keyring = \{([^}]*)\}/.exec(source)?.[1] ?? '';

if (!/\bk_[0-9a-f]{12}\b/.test(keyring)) {
  console.error(
    'No se puede publicar: el llavero de producción está vacío (packages/core/src/keys.ts).',
  );
  process.exit(1);
}
