import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createActivator } from '../src/blocking/activate';
import { installGuard, type Guard } from '../src/blocking/guard';
import { cachedRules, toRules } from '../src/config/rules';
import { fixture } from './helpers';

const grantedSet = new Set<string>();
const isGranted = (category: string) => grantedSet.has(category);
const nativeSrc = () => Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src');
let guard: Guard;

const script = (src: string, assign: 'property' | 'attribute' = 'property') => {
  const element = document.createElement('script');
  if (assign === 'property') element.src = src;
  else element.setAttribute('src', src);
  return element;
};

beforeEach(() => {
  grantedSet.clear();
  document.head.innerHTML = '';
  guard = installGuard(isGranted);
  guard.setRules([{ category: 'analytics', pattern: 'tracker.test/t.js' }]);
});
afterEach(() => guard.uninstall());

describe('guard', () => {
  it.each(['property', 'attribute'] as const)('bloquea al asignar src como %s', (assign) => {
    const element = script('https://tracker.test/t.js?id=1', assign);

    expect(element.getAttribute('type')).toBe('text/plain');
    expect(element.dataset.consent).toBe('analytics');
  });

  it('no deja que un cambio de tipo lo desbloquee', () => {
    const element = script('https://tracker.test/t.js');

    element.type = 'module';
    element.setAttribute('type', 'module');

    expect(element.getAttribute('type')).toBe('text/plain');
    expect(element.dataset.type).toBe('module');
  });

  it('deja pasar lo que no coincide, lo concedido y lo eximido', () => {
    expect(script('https://otro.test/t.js').hasAttribute('type')).toBe(false);

    const exempt = document.createElement('script');
    guard.allow(exempt);
    exempt.src = 'https://tracker.test/t.js';
    expect(exempt.hasAttribute('type')).toBe(false);

    grantedSet.add('analytics');
    expect(script('https://tracker.test/t.js').hasAttribute('type')).toBe(false);
  });

  it('restaura el navegador al desinstalarse', () => {
    const patched = nativeSrc()?.set;
    guard.uninstall();

    expect(nativeSrc()?.set).not.toBe(patched);
    expect(Object.hasOwn(HTMLScriptElement.prototype, 'setAttribute')).toBe(false);
  });
});

describe('activación', () => {
  it('reemplaza solo los scripts de categorías concedidas, conservando atributos', async () => {
    document.head.innerHTML = `
      <script type="text/plain" data-consent="analytics" id="a" data-type="module" data-x="1"></script>
      <script type="text/plain" data-consent="marketing" id="m"></script>`;
    grantedSet.add('analytics');

    await createActivator(isGranted, guard)();

    const activated = document.getElementById('a');
    expect(activated?.getAttribute('type')).toBe('module');
    expect(activated?.getAttribute('data-x')).toBe('1');
    expect(activated?.hasAttribute('data-consent')).toBe(false);
    expect(document.getElementById('m')?.getAttribute('type')).toBe('text/plain');
  });
});

describe('patrones', () => {
  it('nunca bloquea la categoría obligatoria ni acepta entradas inválidas', () => {
    expect(toRules([{ category: 'necessary', pattern: 'a' }, { category: 'x' }, null])).toEqual([]);
    expect(toRules('no es una lista')).toEqual([]);
  });

  it('los lee de la copia guardada', () => {
    const payload = JSON.stringify({ banner: { scripts: [{ category: 'x', pattern: 'p' }] } });
    localStorage.setItem(
      'doppio-consents:config:pk_r',
      JSON.stringify({ envelope: { ...fixture.envelope, payload } }),
    );

    expect(cachedRules('pk_r')).toEqual([{ category: 'x', pattern: 'p' }]);
    expect(cachedRules('pk_sin_copia')).toEqual([]);
  });
});
