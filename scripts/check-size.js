import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT = 15 * 1024;
const read = (path) => readFileSync(new URL(`../packages/core/${path}`, import.meta.url));

const bundle = read('dist/consents.iife.js');
const size = gzipSync(bundle, { level: 9 }).length;

console.log(`IIFE del núcleo: ${size} bytes gzip (límite: menos de ${LIMIT})`);

if (size >= LIMIT) {
  console.error('Se excedió el presupuesto de tamaño.');
  process.exit(1);
}

const { publicKey } = JSON.parse(read('test/fixtures/platform-config.json'));

if (bundle.includes(publicKey)) {
  console.error('El build publicable incluye la llave de prueba.');
  process.exit(1);
}
