import { describe, expect, it } from 'vitest';
import pkg from '../package.json';
import { consents } from '../src/index';

describe('consents', () => {
  it('expone la versión del paquete', () => {
    expect(consents.version).toBe(pkg.version);
  });

  it('se instala en window desde el entry IIFE', async () => {
    await import('../src/iife');

    expect(window.consents).toBe(consents);
  });
});
