import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderArsopForm } from '../src/arsop/form';
import { isValidRut } from '../src/arsop/rut';
import type { ConfigState } from '../src/config/load';
import type { SiteConfig } from '../src/config/types';
import { fixture } from './helpers';

const config = JSON.parse(fixture.envelope.payload) as SiteConfig;
const api = 'https://consents.doppio.cl/api/v1';
const fetchMock = vi.fn<typeof fetch>();
const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers }));
const success = () =>
  reply(201, { tracking_code: 'AR-7KQ2-M9XD', received_at: '2026-05-01T14:30:00Z', due_at: 'x' });

function mount(state: ConfigState = { status: 'closed', failure: 'network' }) {
  const host = document.createElement('div');
  document.body.append(host);
  renderArsopForm(host, { siteKey: 'pk_test', apiUrl: api, ready: Promise.resolve(state) });
  const root = host.shadowRoot as ShadowRoot;
  const control = (id: string) => root.getElementById(id) as HTMLInputElement;
  const fill = (values: Record<string, string> = {}) => {
    const all = {
      name: ' Persona Ejemplo ',
      email: 'persona@example.com',
      right_type: 'access',
      message: 'Quiero saber qué datos tienen.',
      ...values,
    };
    for (const [id, value] of Object.entries(all)) control(id).value = value;
  };
  const submit = () =>
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
  const text = (selector: string) => root.querySelector(selector)?.textContent ?? '';

  return { host, root, control, fill, submit, text };
}

beforeEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  fetchMock.mockReset().mockImplementation(success);
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('RUT', () => {
  it.each(['11.111.111-1', '111111111', '12.345.678-5', '10.000.013-K', '10000013k'])(
    'acepta %s',
    (rut) => expect(isValidRut(rut)).toBe(true),
  );

  it.each(['11.111.111-2', '1-9', '01.234.567-4', 'abc', '', '123456789012-3'])(
    'rechaza %s',
    (rut) => expect(isValidRut(rut)).toBe(false),
  );
});

describe('formulario ARSOP', () => {
  it('envía solo los campos del contrato y muestra el código', async () => {
    const form = mount();
    form.fill();

    form.submit();
    await vi.waitFor(() => expect(form.text('.code')).toBe('AR-7KQ2-M9XD'));

    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${api}/arsop/requests?site_key=pk_test`);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      name: 'Persona Ejemplo',
      email: 'persona@example.com',
      right_type: 'access',
      message: 'Quiero saber qué datos tienen.',
      hp_reference: '',
    });
    expect(form.text('[role="status"]')).toContain('1 de mayo de 2026');
    expect(form.root.querySelector('form')).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('incluye el RUT y el honeypot cuando vienen con contenido', async () => {
    const form = mount();
    form.fill({ rut: '11.111.111-1' });
    (form.root.querySelector('[name="hp_reference"]') as HTMLInputElement).value = 'bot';

    form.submit();

    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      rut: '11.111.111-1',
      hp_reference: 'bot',
    });
  });

  it('valida antes de enviar y marca los campos', () => {
    const form = mount();
    form.fill({ name: '   ', email: 'sin-arroba', rut: '11.111.111-2', right_type: '' });

    form.submit();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(form.text('#name-error')).toBe('Completa este campo.');
    expect(form.text('#email-error')).toBe('Escribe un correo válido.');
    expect(form.text('#rut-error')).toContain('RUT no es válido');
    expect(form.text('#right_type-error')).toBe('Elige una opción.');
    expect(form.control('name').getAttribute('aria-invalid')).toBe('true');
    expect(form.control('message').getAttribute('aria-invalid')).toBe('false');
  });

  it('no envía dos veces mientras espera', () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    const form = mount();
    form.fill();

    form.submit();
    form.submit();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(form.text('button')).toBe('Enviando…');
  });

  it.each([
    [
      'errores por campo',
      () =>
        reply(422, { error: { code: 'validation_failed', fields: { email: ['Correo malo.'] } } }),
      'Revisa los campos marcados.',
    ],
    ['el límite', () => reply(429, {}, { 'Retry-After': '600' }), 'en 10 minutos'],
    [
      'el sitio inactivo',
      () => reply(403, { error: { code: 'site_inactive' } }),
      'no está disponible',
    ],
    ['un error del servidor', () => reply(500, { error: { code: 'server_error' } }), 'más tarde'],
    ['la falta de red', () => Promise.reject(new TypeError('offline')), 'No pudimos confirmar'],
  ])('explica %s sin borrar lo escrito', async (_case, response, message) => {
    fetchMock.mockImplementation(response);
    const form = mount();
    form.fill();

    form.submit();
    await vi.waitFor(() => expect(form.text('.alert')).toContain(message));

    expect(form.control('message').value).toBe('Quiero saber qué datos tienen.');
    expect(form.text('button')).toBe('Enviar solicitud');
    if (_case === 'errores por campo') expect(form.text('#email-error')).toBe('Correo malo.');
  });

  it('toma el color y la política de la configuración', async () => {
    const form = mount({ status: 'ready', config, source: 'network', verified: true });

    await vi.waitFor(() => expect(form.root.querySelector('a')?.href).toBe(config.policy.url));

    expect(form.host.style.getPropertyValue('--primary')).toBe('#27381f');
  });
});
