import type { SiteConfig } from '../config/types';
import { REQUIRED_CATEGORY, type Consent } from '../consent/store';
import { FORM_TAG } from '../arsop/form';
import { renderMarkdown } from '../policy/markdown';
import { palette } from './color';
import { applyFont, button, element, policyUrl, shadowHost } from './element';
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

/** Los textos de la configuración se insertan siempre como texto, nunca como HTML. */
export function createBanner(config: SiteConfig, actions: BannerActions): Banner {
  const { texts, categories, appearance } = config.banner;
  const text = (key: string): string => texts[key] ?? '';

  const { host, root } = shadowHost(STYLES, palette(appearance.primary_color));
  applyFont(host, appearance.font_family);
  host.id = HOST_ID;

  const acceptAll = () => actions.save(categories.map((category) => category.key));
  const rejectAll = () => actions.save([]);
  // Mismo estilo para aceptar y rechazar: ninguna opción pesa más que la otra.
  const choices = () => [
    button(text('accept_all'), 'choice', acceptAll),
    button(text('reject_all'), 'choice', rejectAll),
  ];

  const configured = ['bottom', 'bottom_left', 'center'].includes(appearance.position)
    ? appearance.position
    : 'bottom';
  let position = configured;
  const banner = element(
    'div',
    {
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
  const content = url ? null : config.policy.content;
  const policyLink = url
    ? element('a', { class: 'link', href: url }, text('policy_link'))
    : content
      ? button(text('policy_link'), 'link', () => showPolicy(true))
      : null;

  const preferences = element(
    'div',
    {},
    element('p', { id: 'preferences-description' }, text('preferences_description')),
    ...rows,
    ...(policyLink ? [element('p', { class: 'policy' }, policyLink)] : []),
    element(
      'div',
      { class: 'actions' },
      ...choices(),
      button(text('save'), 'choice', () =>
        actions.save([...checkboxes].filter(([, input]) => input.checked).map(([key]) => key)),
      ),
    ),
  );
  // Sin URL, la política se lee dentro del panel. «Volver» es fijo: no viene en la configuración.
  const back = button('Volver', 'link back', () => {
    showPolicy(false);
    policyLink?.focus();
  });
  const reader = element(
    'div',
    {},
    back,
    element('div', { class: 'prose' }, ...renderMarkdown(content ?? '')),
  );
  const dialog = element(
    'dialog',
    {
      class: 'box',
      'aria-modal': 'true',
      'aria-labelledby': 'preferences-title',
      'aria-describedby': 'preferences-description',
    },
    heading,
    preferences,
    reader,
  );

  function showPolicy(visible: boolean): void {
    preferences.hidden = visible;
    reader.hidden = !visible;
    dialog.scrollTop = 0;
    if (visible) back.focus();
  }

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

  // Espacio al final de la página para que el banner no tape su último contenido. Solo se
  // reserva cuando el banner es una barra (o una tarjeta que ocupa todo el ancho, como en móvil),
  // o cuando hay un formulario ARSOP que no puede quedar tapado. Va en un elemento propio:
  // el `padding-bottom` del `body` es del sitio y no se toca.
  const spacer = element('div', { 'data-doppio-spacer': '', 'aria-hidden': 'true' });
  const reserve = (): void => {
    const asBar = position === 'bottom' || banner.offsetWidth >= window.innerWidth - 24;
    const needed =
      host.isConnected &&
      !banner.hidden &&
      position !== 'center' &&
      (asBar || document.querySelector(FORM_TAG) !== null);
    if (!needed) {
      spacer.remove();
      return;
    }
    spacer.style.height = `${banner.offsetHeight + 24}px`;
    if (!spacer.isConnected) document.body.append(spacer);
  };

  const sync = (): void => {
    const decided = actions.isDecided();
    banner.hidden = decided;
    if (reopen) reopen.hidden = !decided;
    reserve();
  };

  function openPreferences(): void {
    if (dialog.open) return;
    opener = (root.activeElement ?? document.activeElement) as HTMLElement | null;

    // Nada premarcado salvo lo obligatorio: se muestra solo lo que la persona ya concedió.
    const consent = actions.getConsent();
    for (const [key, input] of checkboxes) input.checked = consent[key] === true;
    showPolicy(false);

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
      dialog.querySelectorAll<HTMLElement>('input:not(:disabled), a[href], button, [tabindex="0"]'),
    ).filter((node) => !node.closest('[hidden]'));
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

  const attach = (): void => {
    // Centrado taparía el formulario: ejercer un derecho no puede exigir decidir antes.
    position = configured === 'center' && document.querySelector(FORM_TAG) ? 'bottom' : configured;
    banner.className = `box banner ${position}`;
    // Primero en el `body`: quien navega con teclado llega al banner antes que al sitio.
    document.body.prepend(host);
    // Un diálogo que salió del documento ya no es modal.
    if (dialog.open) dialog.close();
    // El alto y el ancho solo se conocen con el banner en el documento.
    reserve();
  };

  sync();
  attach();
  // El banner cambia de tamaño con el ancho de la pantalla (móvil, giro) y con su contenido.
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(reserve).observe(banner);
  window.addEventListener('resize', reserve);
  // Las navegaciones sin recarga (View Transitions, Turbo) reemplazan el `body` completo.
  new MutationObserver(() => {
    if (!host.isConnected && document.body) attach();
  }).observe(document.documentElement, { childList: true });

  return {
    openPreferences,
    refresh() {
      sync();
      if (dialog.open) dialog.close();
    },
  };
}
