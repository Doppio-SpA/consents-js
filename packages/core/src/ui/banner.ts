import type { SiteConfig } from '../config/types';
import { REQUIRED_CATEGORY, type Consent } from '../consent/store';
import { palette } from './color';
import { STYLES } from './styles';

export const HOST_ID = 'doppio-consents';

export interface BannerActions {
  getConsent(): Consent;
  /** Hay una decisión vigente. */
  isDecided(): boolean;
  save(categories: string[]): void;
}

export interface Banner {
  openPreferences(): void;
  /** Refleja una decisión nueva: cierra el panel y esconde el banner. */
  refresh(): void;
}

type Attributes = Record<string, string>;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Attributes = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function button(text: string, className: string, onClick: () => void): HTMLButtonElement {
  const node = element('button', { type: 'button', class: className }, text);
  node.addEventListener('click', onClick);
  return node;
}

function icon(): SVGElement {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  const path = document.createElementNS(namespace, 'path');
  for (const [name, value] of Object.entries({
    viewBox: '0 0 24 24',
    width: '24',
    height: '24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'aria-hidden': 'true',
  })) {
    svg.setAttribute(name, value);
  }
  // Controles deslizantes.
  path.setAttribute('d', 'M4 7h9m4 0h3M4 17h3m4 0h9M15 4v6M9 14v6');
  svg.append(path);
  return svg;
}

function policyUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, location.href);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

/** Los textos de la configuración se insertan siempre como texto, nunca como HTML. */
export function createBanner(config: SiteConfig, actions: BannerActions): Banner {
  const { texts, categories, appearance } = config.banner;
  const text = (key: string): string => texts[key] ?? '';

  const host = element('div', { id: HOST_ID });
  const root = host.attachShadow({ mode: 'open' });
  // Hoja construida: no exige `unsafe-inline` en la política de seguridad del sitio.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLES);
  root.adoptedStyleSheets = [sheet];

  const { primary, onPrimary, edge } = palette(appearance.primary_color);
  host.style.setProperty('--primary', primary);
  host.style.setProperty('--on-primary', onPrimary);
  host.style.setProperty('--edge', edge);

  const acceptAll = () => actions.save(categories.map((category) => category.key));
  const rejectAll = () => actions.save([]);
  // Mismo estilo para aceptar y rechazar: ninguna opción pesa más que la otra.
  const choices = () => [
    button(text('accept_all'), 'choice', acceptAll),
    button(text('reject_all'), 'choice', rejectAll),
  ];

  const position = ['bottom', 'bottom_left', 'center'].includes(appearance.position)
    ? appearance.position
    : 'bottom';
  const banner = element(
    'div',
    {
      class: `box banner ${position}`,
      role: 'dialog',
      'aria-labelledby': 'title',
      'aria-describedby': 'description',
    },
    element('h2', { id: 'title' }, text('title')),
    element('p', { id: 'description' }, text('description')),
    element('div', { class: 'actions' }, ...choices()),
    element(
      'div',
      { class: 'center-row' },
      button(text('configure'), 'link', () => openPreferences()),
    ),
  );

  const checkboxes = new Map<string, HTMLInputElement>();
  const rows = categories.map(({ key, name, description }, index) => {
    const id = `category-${index}`;
    const input = element('input', {
      type: 'checkbox',
      id,
      'aria-describedby': `${id}-description`,
    });
    input.disabled = key === REQUIRED_CATEGORY;
    checkboxes.set(key, input);

    const label = element('label', { for: id }, name);
    if (input.disabled) {
      label.append(' ', element('span', { class: 'tag' }, `(${text('always_active')})`));
    }

    return element(
      'div',
      { class: 'category' },
      input,
      element('div', {}, label, element('p', { id: `${id}-description` }, description)),
    );
  });

  const heading = element(
    'h2',
    { id: 'preferences-title', tabindex: '-1' },
    text('preferences_title'),
  );
  const url = policyUrl(config.policy.url);
  const dialog = element(
    'dialog',
    {
      class: 'box',
      'aria-modal': 'true',
      'aria-labelledby': 'preferences-title',
      'aria-describedby': 'preferences-description',
    },
    heading,
    element('p', { id: 'preferences-description' }, text('preferences_description')),
    ...rows,
    ...(url
      ? [
          element(
            'p',
            { class: 'policy' },
            element('a', { class: 'link', href: url }, text('policy_link')),
          ),
        ]
      : []),
    element(
      'div',
      { class: 'actions' },
      ...choices(),
      button(text('save'), 'choice', () =>
        actions.save([...checkboxes].filter(([, input]) => input.checked).map(([key]) => key)),
      ),
    ),
  );

  const side = appearance.reopen_button;
  const reopen =
    side === 'hidden'
      ? null
      : button('', `reopen ${side === 'bottom_right' ? side : 'bottom_left'}`, () =>
          openPreferences(),
        );
  reopen?.setAttribute('aria-label', text('reopen'));
  reopen?.setAttribute('title', text('reopen'));
  reopen?.append(icon());

  root.append(banner, dialog, ...(reopen ? [reopen] : []));

  let opener: HTMLElement | null = null;

  const sync = (): void => {
    const decided = actions.isDecided();
    banner.hidden = decided;
    if (reopen) reopen.hidden = !decided;
  };

  function openPreferences(): void {
    if (dialog.open) return;
    opener = (root.activeElement ?? document.activeElement) as HTMLElement | null;

    // Nada premarcado salvo lo obligatorio: se muestra solo lo que la persona ya concedió.
    const consent = actions.getConsent();
    for (const [key, input] of checkboxes) input.checked = consent[key] === true;

    dialog.showModal();
    heading.focus();
  }

  dialog.addEventListener('close', () => {
    // Quien abrió el panel puede haberse escondido al decidir.
    const target = opener?.isConnected && !opener.closest('[hidden]') ? opener : reopen;
    target?.focus();
  });

  // `showModal` deja inerte la página, pero el tabulador puede salir hacia el navegador.
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>('input:not(:disabled), a[href], button'),
    );
    const first = focusable[0];
    const last = focusable.at(-1);
    const current = root.activeElement;

    if (event.shiftKey && (current === first || current === heading)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && current === last) {
      event.preventDefault();
      first?.focus();
    }
  });

  sync();
  // Primero en el `body`: quien navega con teclado llega al banner antes que al sitio.
  document.body.prepend(host);

  return {
    openPreferences,
    refresh() {
      sync();
      if (dialog.open) dialog.close();
    },
  };
}
