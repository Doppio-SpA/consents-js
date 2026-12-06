import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigState } from '../src/config/load';
import type { SiteConfig } from '../src/config/types';
import { renderPolicy } from '../src/policy/element';
import { renderMarkdown } from '../src/policy/markdown';
import { createBanner, HOST_ID } from '../src/ui/banner';
import { fixture } from './helpers';

const base = JSON.parse(fixture.envelope.payload) as SiteConfig;
const withContent = (content: string): SiteConfig => ({
  ...base,
  policy: { ...base.policy, url: null, content },
});

const html = (markdown: string): string => {
  const box = document.createElement('div');
  box.append(...renderMarkdown(markdown));
  return box.innerHTML;
};

beforeEach(() => (document.body.innerHTML = ''));

describe('Markdown', () => {
  it.each([
    ['# Título\n### Otro ###', '<h2>Título</h2><h4>Otro</h4>'],
    ['## Primero\n### Segundo', '<h2>Primero</h2><h3>Segundo</h3>'],
    ['Una línea\nsigue.\n\nOtra.', '<p>Una línea sigue.</p><p>Otra.</p>'],
    ['Con salto  \naquí', '<p>Con salto<br>aquí</p>'],
    ['**negrita** y *cursiva*', '<p><strong>negrita</strong> y <em>cursiva</em></p>'],
    ['__a__ _b_ nombre_de_campo', '<p><strong>a</strong> <em>b</em> nombre_de_campo</p>'],
    ['**a *b* c**', '<p><strong>a <em>b</em> c</strong></p>'],
    ['2 * 3 * 4 y \\*literal\\*', '<p>2 * 3 * 4 y *literal*</p>'],
    ['- uno\n- dos', '<ul><li>uno</li><li>dos</li></ul>'],
    ['1. uno\n\n2. dos', '<ol><li>uno</li><li>dos</li></ol>'],
    ['- a\n  - b\n- c', '<ul><li><p>a</p><ul><li>b</li></ul></li><li>c</li></ul>'],
    ['Texto:\n- uno', '<p>Texto:</p><ul><li>uno</li></ul>'],
  ])('convierte %j', (markdown, expected) => {
    expect(html(markdown)).toBe(expected);
  });

  it('convierte tablas', () => {
    expect(html('| Dato | Uso |\n| --- | :-: |\n| **RUT** | a \\| b |\n\nFin')).toBe(
      '<div class="table" tabindex="0"><table><thead><tr><th>Dato</th><th>Uso</th></tr></thead>' +
        '<tbody><tr><td><strong>RUT</strong></td><td>a | b</td></tr></tbody></table></div><p>Fin</p>',
    );
  });

  it.each([
    ['[web](https://a.cl/x_(y))', 'https://a.cl/x_(y)'],
    ['[correo](mailto:a@b.cl)', 'mailto:a@b.cl'],
    ['[fono](tel:+56900000000 "Llamar")', 'tel:+56900000000'],
  ])('enlaza %s', (markdown, href) => {
    expect(html(markdown)).toContain(`<a href="${href}">`);
  });

  it.each([
    '[x](javascript:alert(1))',
    '[x](JaVaScRiPt:alert)',
    '[x](data:text/html,<b>)',
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '# <iframe src=x>',
    '| <svg onload=alert(1)> |\n|---|\n| <a href=javascript:x>y</a> |',
    '- [<img src=x>](https://a.cl" onmouseover="alert(1))',
    '![img](https://tercero.test/pixel.png)',
  ])('no deja pasar nada activo en %j', (markdown) => {
    const box = document.createElement('div');
    box.append(...renderMarkdown(markdown));

    expect(box.querySelector('script, img, iframe, svg')).toBeNull();
    for (const node of box.querySelectorAll('*')) {
      expect(node.getAttributeNames().filter((name) => name.startsWith('on'))).toEqual([]);
      expect(node.getAttribute('href') ?? 'https:').toMatch(/^(https?|mailto|tel):/);
    }
  });
});

describe('<doppio-policy>', () => {
  const render = async (state: ConfigState) => {
    const host = document.createElement('div');
    renderPolicy(host, Promise.resolve(state));
    await vi.waitFor(() => expect(host.shadowRoot?.textContent).not.toBe(''));
    return host.shadowRoot as ShadowRoot;
  };

  it('muestra el contenido con su versión y fecha', async () => {
    const root = await render({
      status: 'ready',
      config: withContent('## Datos'),
      source: 'network',
      verified: true,
    });

    expect(root.querySelector('.meta')?.textContent).toMatch(/^Versión 1 · \d+ de \w+ de 2026$/);
    expect(root.querySelector('h2')?.textContent).toBe('Datos');
  });

  it('enlaza cuando la plataforma entrega una URL', async () => {
    const root = await render({ status: 'ready', config: base, source: 'cache', verified: true });

    expect(root.querySelector('a')?.href).toBe(base.policy.url);
  });

  it('avisa cuando no hay configuración', async () => {
    const root = await render({ status: 'closed', failure: 'network' });

    expect(root.textContent).toBe('La política no está disponible en este momento.');
  });
});

describe('banner', () => {
  const mount = (config: SiteConfig, decided = false) => {
    const banner = createBanner(config, {
      getConsent: () => ({ necessary: true }),
      isDecided: () => decided,
      save: () => {},
    });
    const root = document.getElementById(HOST_ID)?.shadowRoot as ShadowRoot;
    return { banner, root };
  };
  const centered = {
    ...base,
    banner: { ...base.banner, appearance: { ...base.banner.appearance, position: 'center' } },
  };

  it('muestra dentro del panel la política que no tiene URL', () => {
    const { banner, root } = mount(withContent('Texto de la política'));
    banner.openPreferences();
    const press = (label: string) =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('dialog button'))
        .find((node) => node.textContent === label)
        ?.click();
    const reader = root.querySelector('.prose')?.parentElement;
    expect(reader?.hidden).toBe(true);

    press('Ver la política de privacidad');
    expect(reader?.hidden).toBe(false);
    expect(reader?.textContent).toContain('Texto de la política');

    press('Volver');
    expect(reader?.hidden).toBe(true);
  });

  describe('espaciador al final de la página', () => {
    const spacer = () => document.querySelector<HTMLElement>('[data-doppio-spacer]');
    const withPosition = (position: string): SiteConfig => ({
      ...base,
      banner: { ...base.banner, appearance: { ...base.banner.appearance, position } },
    });
    // happy-dom no calcula el diseño: se fija el tamaño que tendría el banner.
    const layout = (width: number, height: number, viewport = 1024) => {
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => width);
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => height);
      window.innerWidth = viewport;
    };
    afterEach(() => vi.restoreAllMocks());

    it('barra abajo: reserva la altura del banner mientras está visible', () => {
      layout(1000, 120);
      mount(withPosition('bottom'));
      expect(spacer()?.style.height).toBe('144px');
      expect(spacer()?.parentElement).toBe(document.body);
    });

    it('barra abajo: no existe si ya se decidió', () => {
      layout(1000, 120);
      mount(withPosition('bottom'), true);
      expect(spacer()).toBeNull();
    });

    it('se quita al decidir, sin esperar otro evento', () => {
      layout(1000, 120);
      let decided = false;
      const banner = createBanner(withPosition('bottom'), {
        getConsent: () => ({ necessary: true }),
        isDecided: () => decided,
        save: () => {},
      });
      expect(spacer()).not.toBeNull();
      decided = true;
      banner.refresh();
      expect(spacer()).toBeNull();
    });

    it('tarjeta flotante en escritorio: sin espaciador ni elementos extra en el body', () => {
      layout(380, 255);
      mount(withPosition('bottom_left'));
      expect(spacer()).toBeNull();
      expect(Array.from(document.body.children).map((node) => node.id)).toEqual([HOST_ID]);
    });

    it('tarjeta que ocupa todo el ancho (móvil): se trata como barra', () => {
      layout(366, 300, 390);
      mount(withPosition('bottom_left'));
      expect(spacer()?.style.height).toBe('324px');
    });

    it('se recalcula al cambiar el tamaño o girar la pantalla', () => {
      layout(380, 255, 1024);
      mount(withPosition('bottom_left'));
      expect(spacer()).toBeNull();

      layout(366, 255, 390);
      window.dispatchEvent(new Event('resize'));
      expect(spacer()?.style.height).toBe('279px');

      layout(380, 255, 1024);
      window.dispatchEvent(new Event('resize'));
      expect(spacer()).toBeNull();
    });

    it('con formulario ARSOP y sin decisión reserva espacio aunque sea tarjeta', () => {
      layout(380, 255);
      document.body.innerHTML = '<doppio-arsop-form></doppio-arsop-form>';
      mount(withPosition('bottom_left'));
      expect(spacer()?.style.height).toBe('279px');

      document.body.innerHTML = '<doppio-arsop-form></doppio-arsop-form>';
      mount(withPosition('bottom_left'), true);
      expect(spacer()).toBeNull();
    });

    it('centro: sin espaciador', () => {
      layout(480, 300);
      mount(centered);
      expect(spacer()).toBeNull();
    });

    it('no toca el padding-bottom del body', () => {
      layout(1000, 120);
      document.body.style.paddingBottom = '40px';
      mount(withPosition('bottom'));
      expect(document.body.style.paddingBottom).toBe('40px');
      document.body.style.paddingBottom = '';
    });
  });

  it('vuelve a insertarse cuando reemplazan el body', async () => {
    const { root } = mount(centered);
    const next = document.createElement('body');
    next.append(document.createElement('doppio-arsop-form'));

    document.body.replaceWith(next);

    await vi.waitFor(() => expect(next.firstElementChild?.id).toBe(HOST_ID));
    expect(root.querySelector('.banner')?.classList.contains('bottom')).toBe(true);
  });

  it('baja el banner centrado en las páginas con el formulario ARSOP', () => {
    document.body.innerHTML = '<doppio-arsop-form></doppio-arsop-form>';

    const { root } = mount(centered);

    expect(root.querySelector('.banner')?.classList.contains('bottom')).toBe(true);
  });
});
