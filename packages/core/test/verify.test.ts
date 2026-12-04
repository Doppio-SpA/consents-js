import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyEnvelope } from '../src/config/verify';
import { PRODUCTION_KEYS } from '../src/keys';
import { fixture, fixtureKeyring, testSigner } from './helpers';

const { envelope } = fixture;
const keyIdOf = (publicKey: string): string =>
  `k_${createHash('sha256').update(Buffer.from(publicKey, 'base64')).digest('hex').slice(0, 12)}`;

describe('verifyEnvelope', () => {
  it('acepta una respuesta real firmada por la plataforma', async () => {
    const result = await verifyEnvelope(envelope, fixtureKeyring, 'doppio.cl');

    expect(result.ok && result.config.site.domain).toBe('doppio.cl');
    expect(result.ok && result.config.banner.texts.accept_all).toBe('Aceptar todo');
  });

  it.each(['www.doppio.cl', 'DOPPIO.CL', 'doppio.cl.'])('reconoce el dominio %s', async (host) => {
    expect((await verifyEnvelope(envelope, fixtureKeyring, host)).ok).toBe(true);
  });

  it.each(['otro.cl', 'tienda.doppio.cl', 'localhost'])('rechaza el dominio %s', async (host) => {
    expect(await verifyEnvelope(envelope, fixtureKeyring, host)).toEqual({
      ok: false,
      reason: 'domain_mismatch',
    });
  });

  it('rechaza un payload alterado', async () => {
    const payload = envelope.payload.replace('Aceptar todo', 'Aceptar Todo');

    expect(await verifyEnvelope({ ...envelope, payload }, fixtureKeyring, 'doppio.cl')).toEqual({
      ok: false,
      reason: 'bad_signature',
    });
  });

  it.each(['', 'no es base64', btoa('corta')])('rechaza la firma "%s"', async (signature) => {
    expect(await verifyEnvelope({ ...envelope, signature }, fixtureKeyring, 'doppio.cl')).toEqual({
      ok: false,
      reason: 'bad_signature',
    });
  });

  it.each(['k_otra', 'constructor', '__proto__'])('rechaza el key_id %s', async (key_id) => {
    expect(await verifyEnvelope({ ...envelope, key_id }, fixtureKeyring, 'doppio.cl')).toEqual({
      ok: false,
      reason: 'unknown_key',
    });
  });

  it('elige la llave por key_id cuando el llavero tiene varias', async () => {
    const other = await testSigner();

    const result = await verifyEnvelope(
      envelope,
      { ...other.keyring, ...fixtureKeyring },
      'doppio.cl',
    );

    expect(result.ok).toBe(true);
  });

  it.each([null, 'texto', {}, { payload: 1 }])('rechaza la respuesta %j', async (value) => {
    expect(await verifyEnvelope(value, fixtureKeyring, 'doppio.cl')).toEqual({
      ok: false,
      reason: 'malformed',
    });
  });

  it.each([
    ['no es JSON', 'malformed'],
    ['[]', 'malformed'],
    ['{"schema":2}', 'unsupported_schema'],
    ['{"schema":1}', 'malformed'],
  ])('rechaza el payload firmado %s', async (payload, reason) => {
    const { keyring, sign } = await testSigner();

    expect(await verifyEnvelope(await sign(payload), keyring, 'doppio.cl')).toEqual({
      ok: false,
      reason,
    });
  });
});

describe('llavero de producción', () => {
  it('nombra cada llave como la plataforma y no incluye la de prueba', () => {
    for (const [keyId, publicKey] of Object.entries(PRODUCTION_KEYS)) {
      expect(keyId).toBe(keyIdOf(publicKey));
    }
    expect(keyIdOf(fixture.publicKey)).toBe(fixture.envelope.key_id);
    expect(PRODUCTION_KEYS).not.toHaveProperty(fixture.envelope.key_id);
  });
});
