/**
 * Proof pictures: `npm run proof -- <scene> [<scene>...] [--out <dir>] [--before <dir>]`
 *
 * Sets each named moment up in the real game, takes pictures from fixed spots, and writes them with
 * what was heard (real voices against murmurs) and the graphics memory. The scenes are listed in
 * packages/client/e2e/proof.spec.ts; `all` runs every one.
 *
 * Before and after a change:
 *   npm run proof -- taser --out proof-out/before      (on the code before the change)
 *   npm run proof -- taser --out proof-out/after --before proof-out/before
 * The second run also writes taser-before-after.png. Take both on the same machine.
 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const out = resolve(opt('out') ?? 'proof-out');
const before = opt('before');
const scenes = args.filter((a) => !a.startsWith('--'));
if (!scenes.length) {
  console.log(
    'Which scene? e.g. `npm run proof -- taser` (or `all`). The list is in packages/client/e2e/proof.spec.ts.',
  );
  process.exit(1);
}

const run = spawnSync('npx', ['playwright', 'test', 'e2e/proof.spec.ts', '--trace', 'off'], {
  cwd: resolve('packages/client'),
  stdio: 'inherit',
  env: {
    ...process.env,
    PROOF: scenes.join(','),
    PROOF_OUT: out,
    ...(before ? { PROOF_BEFORE: resolve(before) } : {}),
  },
});
console.log(`\nPictures and notes: ${out}`);
process.exit(run.status ?? 1);
