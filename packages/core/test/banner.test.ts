import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SiteConfig } from '../src/config/types';
import { createBanner, HOST_ID, type BannerActions } from '../src/ui/banner';
import { contrast, palette } from '../src/ui/color';
import { fixture } from './helpers';

const base = JSON.parse(fixture.envelope.payload) as SiteConfig;

function mount(change: (config: SiteConfig) => void = () => {}, decided = false) {
  const config = structuredClone(base);
  change(config);
  const actions = {
    getConsent: vi.fn<BannerActions['getConsent']>(() => ({ necessary: true })),
    isDecided: vi.fn(() => decided),
    save: vi.fn(),
  };
  const banner = createBanner(config, actions);
  const root = document.getElementById(HOST_ID)?.shadowRoot as ShadowRoot;
  const find = <T extends Element = HTMLElement>(selector: string) =>
    root.querySelector<T>(selector);
  const press = (container: string, label: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>(`${container} button`))
      .find((node) => node.textContent === label)
      ?.click();
  const boxes = () => Array.from(root.querySelectorAll<HTMLInputElement>('input'));

  return { actions, banner, root, find, press, boxes };
}

beforeEach(() => (document.body.innerHTML = '<main></main>'));

describe('banner', () => {
  describe('tipografía', () => {
    const fontOf = (family: unknown) => {
      document.body.innerHTML = '<main></main>';
      mount(
        (config) => ((config.banner.appearance as { font_family?: unknown }).font_family = family),
      );
      return document.getElementById(HOST_ID)?.style.getPropertyValue('--font');
    };

    it('aplica la familia configurada con alternativa genérica', () => {
      expect(fontOf('Outfit')).toMatch(/^"Outfit", system-ui/);
      expect(fontOf('Open Sans')).toMatch(/^"Open Sans", system-ui/);
    });

    it('sin familia, o con una dudosa, conserva la tipografía por defecto', () => {
      expect(fontOf(undefined)).toBe('');
      expect(fontOf(null)).toBe('');
      expect(fontOf('x; background: red')).toBe('');
      expect(fontOf('a"b')).toBe('');
    });
  });

  it('muestra los textos y queda primero en el body', () => {
    const { find } = mount();

    expect(document.body.firstElementChild?.id).toBe(HOST_ID);
    expect(find('.banner h2')?.textContent).toBe('Tu privacidad nos importa');
    expect(find('.banner')?.hidden).toBe(false);
    expect(find('.reopen')?.hidden).toBe(true);
  });

  it('inserta los textos como texto, nunca como HTML', () => {
    const { find } = mount((config) => {
      config.banner.texts.title = '<img src=x onerror=alert(1)>';
    });

    expect(find('.banner img')).toBeNull();
    expect(find('.banner h2')?.textContent).toContain('<img');
  });

  it('da el mismo estilo a aceptar y rechazar', () => {
    const { root } = mount();
    const [accept, reject] = Array.from(root.querySelectorAll('.banner .actions button'));

    expect(accept?.className).toBe(reject?.className);
  });

  it.each([
    ['Aceptar todo', ['necessary', 'preferences', 'analytics', 'marketing']],
    ['Rechazar todo', []],
  ])('%s guarda la decisión', (label, expected) => {
    const { actions, press } = mount();

    press('.banner', label);

    expect(actions.save).toHaveBeenCalledWith(expected);
  });

  it('no premarca nada opcional aunque la plataforma lo pida', () => {
    const { banner, boxes } = mount((config) => {
      for (const category of config.banner.categories) category.default_enabled = true;
    });

    banner.openPreferences();

    expect(boxes().map((box) => [box.checked, box.disabled])).toEqual([
      [true, true],
      [false, false],
      [false, false],
      [false, false],
    ]);
  });

  it('refleja lo concedido y guarda lo marcado', () => {
    const { actions, banner, boxes, press } = mount();
    actions.getConsent.mockReturnValue({ necessary: true, analytics: true });
    banner.openPreferences();
    expect(boxes()[2]?.checked).toBe(true);

    (boxes()[3] as HTMLInputElement).checked = true;
    press('dialog', 'Guardar preferencias');

    expect(actions.save).toHaveBeenCalledWith(['necessary', 'analytics', 'marketing']);
  });

  it('con una decisión vigente muestra solo el botón para reabrir', () => {
    const { find } = mount(undefined, true);

    expect(find('.banner')?.hidden).toBe(true);
    expect(find('.reopen')?.hidden).toBe(false);
    expect(find('.reopen')?.getAttribute('aria-label')).toBe('Preferencias de cookies');
  });

  it('respeta el botón oculto', () => {
    const { find } = mount((config) => (config.banner.appearance.reopen_button = 'hidden'), true);

    expect(find('.reopen')).toBeNull();
  });

  it.each([null, '', 'javascript:alert(1)'])('no enlaza la política con la URL %s', (url) => {
    const { find } = mount((config) => (config.policy.url = url));

    expect(find('dialog a')).toBeNull();
  });
});

describe('colores', () => {
  it.each(['#ffffff', '#000000', '#27381f', '#777777', '#ffeb3b', '#e11d48'])(
    'deja legible el texto sobre %s',
    (color) => {
      const { primary, onPrimary, edge } = palette(color);

      expect(contrast(primary, onPrimary)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(edge, '#ffffff')).toBeGreaterThanOrEqual(3);
    },
  );

  it('usa el color por defecto ante un valor inválido', () => {
    expect(palette('red; background: url(x)').primary).toBe('#1f2937');
  });
});
