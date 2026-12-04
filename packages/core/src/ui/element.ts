import type { palette } from './color';

type Attributes = Record<string, string>;

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Attributes = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

export function button(text: string, className: string, onClick: () => void): HTMLButtonElement {
  const node = element('button', { type: 'button', class: className }, text);
  node.addEventListener('click', onClick);
  return node;
}

/** Elemento anfitrión con Shadow DOM, aislado de los estilos del sitio. */
export function shadowHost(styles: string, colors: ReturnType<typeof palette>) {
  const host = element('div');
  const root = host.attachShadow({ mode: 'open' });
  // Hoja construida: no exige `unsafe-inline` en la política de seguridad del sitio.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(styles);
  root.adoptedStyleSheets = [sheet];

  host.style.setProperty('--primary', colors.primary);
  host.style.setProperty('--on-primary', colors.onPrimary);
  host.style.setProperty('--edge', colors.edge);

  return { host, root };
}
