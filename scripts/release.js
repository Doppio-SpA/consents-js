// Uso: node scripts/release.js <patch|minor|major> (la descripción va en la variable DESC).
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const LEVELS = ['patch', 'minor', 'major'];
const PACKAGE = '@doppio-spa/consents';
const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

// Sin shell: la descripción nunca se interpreta como comando.
const run = (command, ...args) => execFileSync(command, args, { cwd: root, stdio: 'inherit' });
const output = (command, ...args) =>
  execFileSync(command, args, { cwd: root, encoding: 'utf8' }).trim();
const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(1);
};

const level = process.argv[2];
const description = (process.env.DESC ?? '').trim();

if (!LEVELS.includes(level)) fail('indica patch, minor o major.');
if (!description) fail(`falta la descripción. Uso: make ${level} DESC="descripción"`);
if (output('git', 'branch', '--show-current') !== 'main') fail('publica desde la rama main.');
if (output('git', 'status', '--porcelain')) fail('hay cambios sin commit.');
run('git', 'fetch', '--quiet', '--tags', 'origin', 'main');
if (output('git', 'rev-list', '--count', 'HEAD..origin/main') !== '0') {
  fail('main está atrasada respecto de origin/main.');
}
run('node', 'scripts/check-release.js');

const pending = readdirSync(new URL('.changeset/', root))
  .filter((name) => name.endsWith('.md') && name !== 'README.md')
  .flatMap((name) => {
    const match = new RegExp(`['"]${PACKAGE}['"]:\\s*(patch|minor|major)`).exec(
      read(`.changeset/${name}`),
    );
    return match ? [match[1]] : [];
  });
const highest = Math.max(-1, ...pending.map((item) => LEVELS.indexOf(item)));
if (highest > LEVELS.indexOf(level)) {
  fail(`hay cambios pendientes de nivel ${LEVELS[highest]}: usa make ${LEVELS[highest]}.`);
}

run('npm', 'run', 'check');
run('npm', 'run', 'test:e2e');

writeFileSync(
  new URL('.changeset/release.md', root),
  `---\n'${PACKAGE}': ${level}\n---\n\n${description}\n`,
);
run('npx', 'changeset', 'version');
run('npm', 'install', '--package-lock-only', '--ignore-scripts');

const { version } = JSON.parse(read('packages/core/package.json'));
if (output('git', 'tag', '--list', version)) fail(`el tag ${version} ya existe.`);

run('git', 'add', '-A');
run('git', 'commit', '-m', `v${version} - ${description}`);
run('git', 'tag', '-a', version, '-m', `v${version} - ${description}`);
run('git', 'push', '--atomic', 'origin', 'main', version);

console.log(`Listo: ${version} con commit, tag y push. GitHub Actions publica el paquete.`);
