import type { SiteConfig } from '../config/types';
import { domReady } from '../dom';
import { palette } from '../ui/color';
import { applyFont, button, element, shadowHost } from '../ui/element';
import { STYLES } from '../ui/styles';

const SELECTOR = 'iframe[data-consent]';
const BLANK = 'about:blank';

export interface Embeds {
  /** Con configuración ya se pueden mostrar los avisos con su botón. */
  configure(config: SiteConfig, accept: (category: string) => void): Promise<void>;
  /** Aplica lo concedido a todos los iframes marcados. */
  refresh(): void;
  /** Deja de vigilar el documento. */
  stop(): void;
}

function notice(iframe: HTMLIFrameElement, config: SiteConfig, onAccept: () => void): HTMLElement {
  const category = iframe.dataset.consent ?? '';
  const name = config.banner.categories.find(({ key }) => key === category)?.name ?? category;
  const { width, height } = iframe.getBoundingClientRect();

  const { host, root } = shadowHost(STYLES, palette(config.banner.appearance.primary_color));
  applyFont(host, config.banner.appearance.font_family);
  host.setAttribute('data-doppio-embed', category);
  // Ocupa el lugar del iframe, también en los diseños que lo posicionan sobre un contenedor.
  const absolute = getComputedStyle(iframe).position === 'absolute';
  Object.assign(
    host.style,
    absolute
      ? { position: 'absolute', inset: '0' }
      : {
          display: 'block',
          width: width ? `${width}px` : '100%',
          maxWidth: '100%',
          minHeight: height ? `${height}px` : '180px',
        },
  );
  if (absolute) host.style.display = 'block';

  // Textos fijos: la plataforma todavía no entrega unos para este aviso.
  root.append(
    element(
      'div',
      { class: 'box embed', role: 'group', 'aria-label': iframe.title || name },
      element('p', {}, `Este contenido requiere aceptar la categoría «${name}».`),
      button('Aceptar y mostrar', 'choice', onAccept),
    ),
  );

  return host;
}

/**
 * Mantiene sin cargar los `<iframe data-consent>` hasta que la categoría se concede. El sitio debe
 * usar `data-src`: con `src`, el navegador puede contactar al tercero antes de que se lo vacíe.
 */
export function createEmbeds(isGranted: (category: string) => boolean): Embeds {
  const notices = new Map<HTMLIFrameElement, { host: HTMLElement; display: string }>();
  let show: ((iframe: HTMLIFrameElement) => HTMLElement) | undefined;

  const removeNotice = (iframe: HTMLIFrameElement): boolean => {
    const entry = notices.get(iframe);
    if (!entry) return false;
    entry.host.remove();
    iframe.style.display = entry.display;
    notices.delete(iframe);
    return true;
  };

  const process = (iframe: HTMLIFrameElement): void => {
    const src = iframe.getAttribute('src');

    if (isGranted(iframe.dataset.consent ?? '')) {
      const wanted = iframe.getAttribute('data-src');
      const hadNotice = removeNotice(iframe);
      if (wanted && src !== wanted) iframe.setAttribute('src', wanted);
      // El botón desapareció: el foco pasa al contenido.
      if (hadNotice) iframe.focus();
      return;
    }

    if (src && src !== BLANK) {
      iframe.setAttribute('data-src', src);
      iframe.setAttribute('src', BLANK);
    }
    if (show && !notices.has(iframe) && iframe.isConnected) {
      const host = show(iframe);
      notices.set(iframe, { host, display: iframe.style.display });
      iframe.before(host);
      iframe.style.setProperty('display', 'none', 'important');
    }
  };

  const refresh = (): void => {
    for (const [iframe] of notices) if (!iframe.isConnected) removeNotice(iframe);
    document.querySelectorAll<HTMLIFrameElement>(SELECTOR).forEach(process);
  };

  const observer = new MutationObserver((mutations) => {
    const relevant = mutations.some((mutation) =>
      [mutation.target, ...mutation.addedNodes, ...mutation.removedNodes].some(
        (node) =>
          node instanceof Element && (node.matches(SELECTOR) || !!node.querySelector('iframe')),
      ),
    );
    if (relevant) refresh();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src'],
  });

  return {
    async configure(config, accept) {
      await domReady();
      show = (iframe) => notice(iframe, config, () => accept(iframe.dataset.consent ?? ''));
      refresh();
    },
    refresh,
    stop: () => observer.disconnect(),
  };
}
