import { createHash } from 'node:crypto';
import { getPublicKeyAsync, signAsync } from '@noble/ed25519';

// Semilla fija y pública a propósito: solo el build de e2e confía en esta llave.
const seed = new Uint8Array(32).fill(7);

export async function e2eKey() {
  const bytes = await getPublicKeyAsync(seed);
  const keyId = `k_${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}`;

  return {
    keyId,
    publicKey: Buffer.from(bytes).toString('base64'),
    sign: async (payload: string) => ({
      payload,
      signature: Buffer.from(await signAsync(Buffer.from(payload), seed)).toString('base64'),
      key_id: keyId,
    }),
  };
}
