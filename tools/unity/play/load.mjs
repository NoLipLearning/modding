// Runs a file that imports the bridge, in Node's own engine, with nothing behind it that paints or plays sound.
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { bar, content, town } from '../../../packages/unity/build/swap.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const { build } = createRequire(createRequire(`${root}/x.js`).resolve('tsx/package.json'))('esbuild');

/** Bundles `from` into `to` the way build/rules.mjs does, runs it, and gives back its globals. */
export async function load(from, to, change = (code) => code) {
  await build({
    entryPoints: [from],
    bundle: true,
    charset: 'ascii',
    logLevel: 'error',
    logOverride: { 'empty-import-meta': 'silent' },
    define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false,"PROD":true}', 'import.meta.url': '""' },
    format: 'iife',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    plugins: [content, bar, town],
    alias: Object.fromEntries(
      ['director', 'shared', 'sim'].map((n) => [`@ci/${n}`, `${root}/packages/${n}/src/index.ts`]),
    ),
    nodePaths: [`${root}/node_modules`],
    outfile: to,
  });
  const files = new Map();
  const host = {
    Log() {},
    Shape() {},
    Parts() {},
    Dress() {},
    Sky() {},
    Paint() {},
    Picture() {},
    Pixels() {},
    Bytes(name) {
      const at = ['', 'street/'].map((d) => `${root}/packages/client/public/models/${d}${name}`).find((f) => existsSync(f));
      if (!files.has(name)) files.set(name, at ? readFileSync(at) : null);
      return files.get(name);
    },
    Fill: (name, to) => to.set(files.get(name)),
  };
  const box = vm.createContext(process.env.LOUD ? { host, console } : { host });
  vm.runInContext(change(readFileSync(to, 'utf8')), box);
  return box;
}
