import type { ConfigState } from '../config/load';
import { element, formatDate, policyUrl } from '../ui/element';
import { PROSE_STYLES, renderMarkdown } from './markdown';

export const POLICY_TAG = 'doppio-policy';

// Sin colores ni tipografía propios: la política se lee como parte del sitio.
const STYLES = `
:host { display: block; }
.meta { font-size: .875em; margin-bottom: 1em; }
${PROSE_STYLES}`;

export function renderPolicy(host: HTMLElement, ready: Promise<ConfigState>): void {
  const root = host.attachShadow({ mode: 'open' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLES);
  root.adoptedStyleSheets = [sheet];

  void ready.then((state) => {
    // Textos fijos: la plataforma todavía no entrega unos para este componente.
    if (state.status !== 'ready') {
      root.append(element('p', {}, 'La política no está disponible en este momento.'));
      return;
    }

    const { version, content, published_at: publishedAt, url } = state.config.policy;
    const date = formatDate(publishedAt ?? '');
    const meta = element(
      'p',
      { class: 'meta', part: 'meta' },
      `Versión ${version}${date && ` · ${date}`}`,
    );
    const link = policyUrl(url);
    const label = state.config.banner.texts.policy_link ?? 'Política de privacidad';
    const body = link
      ? [element('p', {}, element('a', { href: link }, label))]
      : renderMarkdown(content ?? '');

    root.append(meta, element('div', { class: 'prose', part: 'policy' }, ...body));
  });
}

export function definePolicy(ready: Promise<ConfigState>): void {
  if (customElements.get(POLICY_TAG)) return;

  customElements.define(
    POLICY_TAG,
    class extends HTMLElement {
      connectedCallback(): void {
        if (!this.shadowRoot) renderPolicy(this, ready);
      }
    },
  );
}
