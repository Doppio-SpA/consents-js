import { afterEach, describe, expect, it, vi } from 'vitest';
import { getConsents } from '../src/astro/client';
import doppioConsents from '../src/astro/integration';
import { consents } from '../src/index';

interface Plugin {
  resolveId(id: string): string | undefined;
  load(id: string): string | undefined;
}

/** Ejecuta el hook de configuración y devuelve el módulo virtual que lee el componente. */
function virtualModule(base: string): string | undefined {
  const updateConfig = vi.fn();
  const hook = doppioConsents().hooks['astro:config:setup'] as unknown as (options: {
    config: { base: string };
    updateConfig: typeof updateConfig;
  }) => void;
  hook({ config: { base }, updateConfig });
  const plugin = updateConfig.mock.calls[0]?.[0].vite.plugins[0] as Plugin;

  return plugin.load(plugin.resolveId('virtual:doppio-consents') ?? '');
}

afterEach(() => delete window.DoppioConsents);

describe('adaptador de Astro', () => {
  it.each([
    ['/', '/vendor/'],
    ['/sitio', '/sitio/vendor/'],
    ['/sitio/', '/sitio/vendor/'],
  ])('sirve el archivo versionado bajo la base %s', (base, path) => {
    expect(virtualModule(base)).toBe(
      `export const src = "${path}consents-${consents.version}.js";`,
    );
  });

  it('entrega la instancia instalada en la página', () => {
    window.DoppioConsents = consents;

    expect(getConsents()).toBe(consents);
  });

  it('avisa si falta el componente', () => {
    expect(getConsents).toThrow('<DoppioConsents />');
  });
});
