/** Mismo algoritmo (módulo 11) que valida la plataforma. */
export function isValidRut(rut: string): boolean {
  const characters = rut.replace(/[.\-\s]/g, '').toUpperCase();
  const match = /^([1-9]\d{5,7})([\dK])$/.exec(characters);
  if (!match) return false;

  const [, body = '', digit] = match;
  let sum = 0;
  let factor = 2;
  for (let index = body.length - 1; index >= 0; index--) {
    sum += Number(body[index]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const result = 11 - (sum % 11);

  return digit === (result === 11 ? '0' : result === 10 ? 'K' : String(result));
}
