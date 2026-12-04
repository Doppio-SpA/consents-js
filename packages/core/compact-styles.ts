import { readFile } from 'node:fs/promises';
import type { Options } from 'tsup';

type Plugin = NonNullable<Options['esbuildPlugins']>[number];

/** Quita el espacio sobrante de las hojas de estilo declaradas como `…STYLES = \`…\``. */
export const compactStyles: Plugin = {
  name: 'compact-styles',
  setup(build) {
    build.onLoad({ filter: /[\\/]src[\\/].*\.ts$/ }, async ({ path }) => ({
      loader: 'ts',
      contents: (await readFile(path, 'utf8')).replace(
        /(STYLES = `)([^`]*)`/g,
        (_match, head: string, css: string) =>
          `${head}${css
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/\s*([{};,>])\s*/g, '$1')
            .replace(/:\s+/g, ':')}\``,
      ),
    }));
  },
};
