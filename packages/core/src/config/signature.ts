export type SignatureCheck = 'valid' | 'invalid' | 'unsupported';

const decodeBase64 = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/**
 * Verifica Ed25519 con WebCrypto. `unsupported` significa que el navegador no tiene el algoritmo
 * (o no hay WebCrypto), y nunca que la firma o la llave estén mal.
 */
export async function checkSignature(
  signature: string,
  payload: string,
  publicKey: string,
): Promise<SignatureCheck> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return 'unsupported';

  let key: CryptoKey;
  try {
    key = await subtle.importKey('raw', decodeBase64(publicKey), 'Ed25519', false, ['verify']);
  } catch (error) {
    return (error as Error)?.name === 'NotSupportedError' ? 'unsupported' : 'invalid';
  }

  try {
    const valid = await subtle.verify(
      'Ed25519',
      key,
      decodeBase64(signature),
      new TextEncoder().encode(payload),
    );
    return valid ? 'valid' : 'invalid';
  } catch {
    return 'invalid';
  }
}
