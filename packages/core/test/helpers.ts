import { getPublicKeyAsync, signAsync, utils } from '@noble/ed25519';
import type { Envelope } from '../src/config/types';
import fixture from './fixtures/platform-config.json';

export { fixture };
export const fixtureKeyring = { [fixture.envelope.key_id]: fixture.publicKey };

const base64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));

/** Firma payloads arbitrarios con una llave efímera, para los casos que la fixture no cubre. */
export async function testSigner(keyId = 'k_test') {
  const secret = utils.randomSecretKey();
  const keyring = { [keyId]: base64(await getPublicKeyAsync(secret)) };
  const sign = async (payload: string): Promise<Envelope> => ({
    payload,
    signature: base64(await signAsync(new TextEncoder().encode(payload), secret)),
    key_id: keyId,
  });

  return { keyring, sign };
}
