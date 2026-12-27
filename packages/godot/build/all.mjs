// Makes everything in generated/ from the browser game: rules, 3D files, voices, letters. About three minutes.
import { copyFileSync, mkdirSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const run = (f, env = {}) =>
  execFileSync(process.execPath, [`${here}/${f}`], {
    stdio: 'inherit',
    env: { ...process.env, PORT: '5199', ...env },
  });
mkdirSync(`${here}/../generated/fonts`, { recursive: true });
copyFileSync(
  `${root}/node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2`,
  `${here}/../generated/fonts/bold.woff2`,
);
copyFileSync(
  `${root}/node_modules/@fontsource/barlow/files/barlow-latin-500-normal.woff2`,
  `${here}/../generated/fonts/text.woff2`,
);
run('rules.mjs');
const game = spawn(
  process.execPath,
  [`${root}/node_modules/vite/bin/vite.js`, '--port', '5199', '--strictPort', 'packages/client'],
  { cwd: root, stdio: 'ignore' },
);
await new Promise((r) => setTimeout(r, 5000));
try {
  run('export.mjs', { JOBS: 'people' });
  run('export.mjs', { JOBS: 'street' });
} finally {
  game.kill();
}
run('voices.mjs');
