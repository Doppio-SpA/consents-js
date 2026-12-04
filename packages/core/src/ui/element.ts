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

/** Devuelve la dirección absoluta solo si usa uno de los protocolos permitidos. */
export function safeUrl(url: string, protocols: string[]): string | null {
  try {
    const parsed = new URL(url, location.href);
    return protocols.includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
}

export const policyUrl = (url: string | null): string | null =>
  url ? safeUrl(url, ['http:', 'https:']) : null;

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('es-CL', { dateStyle: 'long', timeZone: 'America/Santiago' });
}

/** Elemento anfitrión con Shadow DOM, aislado de los estilos del sitio. */
export function shadowHost(
  styles: string,
  colors: ReturnType<typeof palette>,
  host: HTMLElement = element('div'),
) {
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
