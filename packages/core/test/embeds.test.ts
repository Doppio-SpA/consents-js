import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmbeds, type Embeds } from '../src/blocking/embeds';
import type { SiteConfig } from '../src/config/types';
import { fixture } from './helpers';

const config = JSON.parse(fixture.envelope.payload) as SiteConfig;
const url = 'https://video.test/embed';
const granted = new Set<string>();
const isGranted = (category: string) => granted.has(category);
const iframe = () => document.querySelector('iframe') as HTMLIFrameElement;
const notices = () => Array.from(document.querySelectorAll<HTMLElement>('[data-doppio-embed]'));
const inside = <T extends Element>(selector: string) =>
  notices()[0]?.shadowRoot?.querySelector<T>(selector);

const started: Embeds[] = [];
const start = () => {
  const embeds = createEmbeds(isGranted);
  started.push(embeds);
  return embeds;
};

afterEach(() => started.splice(0).forEach((embeds) => embeds.stop()));
beforeEach(() => {
  granted.clear();
  document.body.innerHTML = '';
});

describe('contenido incrustado', () => {
  it('sin configuración no carga nada ni muestra botón', () => {
    document.body.innerHTML = `<iframe data-consent="marketing" data-src="${url}"></iframe>`;

    start().refresh();

    expect(iframe().hasAttribute('src')).toBe(false);
    expect(notices()).toHaveLength(0);
  });

  it('vacía un iframe que traía src y recuerda la dirección', () => {
    document.body.innerHTML = `<iframe data-consent="marketing" src="${url}"></iframe>`;

    start().refresh();

    expect(iframe().getAttribute('src')).toBe('about:blank');
    expect(iframe().getAttribute('data-src')).toBe(url);
  });

  it('muestra un aviso y pide aceptar su categoría', async () => {
    document.body.innerHTML = `<iframe data-consent="marketing" data-src="${url}"></iframe>`;
    const accept = vi.fn();

    await start().configure(config, accept);
    inside<HTMLButtonElement>('button')?.click();

    expect(inside('p')?.textContent).toContain('«Marketing»');
    expect(iframe().style.display).toBe('none');
    expect(accept).toHaveBeenCalledWith('marketing');
  });

  it('al conceder la categoría carga el iframe y quita el aviso', async () => {
    document.body.innerHTML = `<iframe data-consent="marketing" data-src="${url}"></iframe>`;
    const embeds = start();
    await embeds.configure(config, vi.fn());

    granted.add('marketing');
    embeds.refresh();

    expect(iframe().getAttribute('src')).toBe(url);
    expect(iframe().style.display).toBe('');
    expect(notices()).toHaveLength(0);
  });

  it('atiende los iframes agregados después y limpia los retirados', async () => {
    await start().configure(config, vi.fn());

    document.body.innerHTML = `<div><iframe data-consent="analytics" data-src="${url}"></iframe></div>`;
    await vi.waitFor(() => expect(notices()).toHaveLength(1));

    iframe().remove();
    await vi.waitFor(() => expect(notices()).toHaveLength(0));
  });
});
