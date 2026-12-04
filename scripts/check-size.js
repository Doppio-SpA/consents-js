import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT = 15 * 1024;
const file = new URL('../packages/core/dist/consents.iife.js', import.meta.url);
const size = gzipSync(readFileSync(file), { level: 9 }).length;

console.log(`IIFE del núcleo: ${size} bytes gzip (límite: menos de ${LIMIT})`);

if (size >= LIMIT) {
  console.error('Se excedió el presupuesto de tamaño.');
  process.exit(1);
}
