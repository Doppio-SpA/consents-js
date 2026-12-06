import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SiteConfig } from '../src/config/types';
import { createConsents } from '../src/index';
import { HOST_ID } from '../src/ui/banner';
import { fixture } from './helpers';

const config = JSON.parse(fixture.envelope.payload) as SiteConfig;
const endpoints = {
  consents: 'https://sitio.cl/?rest_route=/dcwp/v1/consents',
  arsop: 'https://sitio.cl/?rest_route=/dcwp/v1/arsop/requests',
};

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<main></main>';
  vi.stubGlobal('fetch', vi.fn());
});

const panel = () =>
  document.getElementById(HOST_ID)?.shadowRoot?.querySelector('dialog') as HTMLDialogElement;

// Cada test registra su propio listener global de clic; se prueba sobre un documento limpio.
async function setup(markup: string) {
  document.body.insertAdjacentHTML('beforeend', markup);
  await createConsents().init({ embedded: { config, endpoints } });
}

function click(selector: string) {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  (document.querySelector(selector) as Element).dispatchEvent(event);
  return event;
}

describe('reabrir preferencias con atributo o clase', () => {
  it.each([
    ['atributo', '<a id="a" href="#" data-consents-open>Cookies</a>', '#a'],
    ['clase', '<a id="a" href="#" class="consents-open">Cookies</a>', '#a'],
    ['hijo del atributo', '<a href="#" data-consents-open><span id="a">Cookies</span></a>', '#a'],
    ['hijo de la clase', '<a href="#" class="consents-open"><i id="a"></i></a>', '#a'],
  ])('abre el panel con %s y cancela el enlace', async (_name, markup, target) => {
    await setup(markup);
    expect(panel().open).toBe(false);

    const event = click(target);

    expect(panel().open).toBe(true);
    expect(event.defaultPrevented).toBe(true);
  });

  it('no abre el panel con un elemento sin atributo ni clase', async () => {
    await setup('<a id="a" href="#" class="otra-clase">Cookies</a>');

    const event = click('#a');

    expect(panel().open).toBe(false);
    expect(event.defaultPrevented).toBe(false);
  });
});
