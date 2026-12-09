import type { ConfigState } from '../config/load';
import { palette } from '../ui/color';
import { applyFont, element, formatDate, policyUrl, shadowHost } from '../ui/element';
import { isValidRut } from './rut';
import { sendArsopRequest, type ArsopRequest } from './send';
import { FORM_STYLES } from './styles';

export const FORM_TAG = 'doppio-arsop-form';

export interface FormContext {
  /** URL a la que se envía la solicitud. */
  url: string;
  /** Modo embebido: se muestran los mensajes de error que devuelva el sitio. */
  siteMessages: boolean;
  /** Para el color, la política y el contacto: el formulario funciona sin configuración. */
  ready: Promise<ConfigState>;
}

// Textos fijos: la plataforma todavía no entrega unos para el formulario.
const RIGHTS = [
  ['access', 'Acceso'],
  ['rectification', 'Rectificación'],
  ['erasure', 'Supresión'],
  ['objection', 'Oposición'],
  ['portability', 'Portabilidad'],
] as const;

type Name = 'name' | 'email' | 'rut' | 'right_type' | 'message';
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function validate(name: Name, value: string): string {
  if (name === 'rut') {
    return value && !isValidRut(value)
      ? 'El RUT no es válido. Revisa el número y el dígito verificador.'
      : '';
  }
  if (!value) return name === 'right_type' ? 'Elige una opción.' : 'Completa este campo.';
  if (name === 'email' && !/^[^\s@]+@[^\s@]+$/.test(value)) return 'Escribe un correo válido.';
  return '';
}

export function renderArsopForm(host: HTMLElement, context: FormContext): void {
  const root = shadowHost(FORM_STYLES, palette(''), host).root;
  const fields = new Map<Name, { control: Control; error: HTMLElement }>();

  const field = (name: Name, label: string, control: Control): HTMLElement => {
    const error = element('p', { class: 'error', part: 'error', id: `${name}-error` });
    control.id = name;
    control.setAttribute('name', name);
    control.setAttribute('part', 'input');
    control.setAttribute('aria-describedby', error.id);
    fields.set(name, { control, error });

    return element(
      'div',
      { class: 'field', part: 'field' },
      element('label', { for: name, part: 'label' }, label),
      control,
      error,
    );
  };

  const rights = element(
    'select',
    { required: '' },
    element('option', { value: '' }, 'Selecciona…'),
    ...RIGHTS.map(([value, label]) => element('option', { value }, label)),
  );
  const trap = element('input', {
    type: 'text',
    name: 'hp_reference',
    tabindex: '-1',
    autocomplete: 'off',
  });
  const alert = element('p', { class: 'alert', part: 'alert', role: 'alert' });
  const submit = element('button', { type: 'submit', part: 'button' }, 'Enviar solicitud');
  const policy = element('p', { class: 'policy', part: 'policy' });
  policy.hidden = true;

  const form = element(
    'form',
    { class: 'form', part: 'form', novalidate: '' },
    field(
      'name',
      'Nombre',
      element('input', { type: 'text', autocomplete: 'name', maxlength: '150', required: '' }),
    ),
    field(
      'email',
      'Correo electrónico',
      element('input', { type: 'email', autocomplete: 'email', maxlength: '254', required: '' }),
    ),
    field('rut', 'RUT (opcional)', element('input', { type: 'text', maxlength: '20' })),
    field('right_type', 'Derecho que quieres ejercer', rights),
    field('message', 'Mensaje', element('textarea', { maxlength: '5000', required: '' })),
    element('div', { class: 'trap', 'aria-hidden': 'true' }, trap),
    policy,
    alert,
    submit,
  );
  root.append(form);

  let contact = '';
  void context.ready.then((state) => {
    if (state.status !== 'ready') return;
    const email: unknown =
      state.config.privacy_contact_email ?? state.config.policy.privacy_contact_email;
    if (typeof email === 'string') contact = email.trim();
    const { appearance, texts } = state.config.banner;
    const colors = palette(appearance.primary_color);
    host.style.setProperty('--primary', colors.primary);
    host.style.setProperty('--on-primary', colors.onPrimary);
    host.style.setProperty('--edge', colors.edge);
    applyFont(host, appearance.font_family);

    const url = policyUrl(state.config.policy.url);
    if (url) {
      policy.append(element('a', { href: url }, texts.policy_link ?? 'Política de privacidad'));
      policy.hidden = false;
    }
  });

  const showErrors = (messages: Partial<Record<string, string>>): boolean => {
    let first: Control | undefined;
    for (const [name, { control, error }] of fields) {
      const message = messages[name] ?? '';
      error.textContent = message;
      control.setAttribute('aria-invalid', String(message !== ''));
      if (message) first ??= control;
    }
    first?.focus();
    return first !== undefined;
  };

  const showSuccess = (trackingCode: string, receivedAt: string): void => {
    const title = element(
      'p',
      { tabindex: '-1' },
      element('strong', {}, 'Recibimos tu solicitud.'),
    );
    const date = formatDate(receivedAt);
    const result = element(
      'div',
      { class: 'form', part: 'success', role: 'status' },
      title,
      element('p', {}, 'Tu código de seguimiento es:'),
      element('span', { class: 'code', part: 'code' }, trackingCode),
      element('p', {}, `Guárdalo para consultar por tu solicitud.${date && ` Fecha: ${date}.`}`),
    );
    form.replaceWith(result);
    title.focus();
  };

  let sending = false;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (sending) return;

    const value = (name: Name): string => fields.get(name)?.control.value.trim() ?? '';
    const errors = Object.fromEntries([...fields.keys()].map((n) => [n, validate(n, value(n))]));
    alert.textContent = '';
    if (showErrors(errors)) {
      alert.textContent = 'Revisa los campos marcados.';
      return;
    }

    const rut = value('rut');
    const request: ArsopRequest = {
      name: value('name'),
      email: value('email'),
      right_type: value('right_type'),
      message: value('message'),
      hp_reference: trap.value,
      ...(rut && { rut }),
    };

    // `aria-disabled` en vez de `disabled`: el botón no pierde el foco.
    const busy = (state: boolean): void => {
      sending = state;
      form.setAttribute('aria-busy', String(state));
      submit.setAttribute('aria-disabled', String(state));
      submit.textContent = state ? 'Enviando…' : 'Enviar solicitud';
    };
    busy(true);

    const options = {
      url: context.url,
      siteMessages: context.siteMessages,
      contact: () => contact,
    };
    void sendArsopRequest(options, request).then((result) => {
      busy(false);
      if (result.ok) {
        showSuccess(result.trackingCode, result.receivedAt);
      } else {
        showErrors(result.fields);
        alert.textContent = result.message;
      }
    });
  });
}

/** La clase se crea aquí para que importar el paquete en el servidor no requiera `HTMLElement`. */
export function defineArsopForm(context: FormContext): void {
  if (customElements.get(FORM_TAG)) return;

  customElements.define(
    FORM_TAG,
    class extends HTMLElement {
      connectedCallback(): void {
        if (!this.shadowRoot) renderArsopForm(this, context);
      }
    },
  );
}
