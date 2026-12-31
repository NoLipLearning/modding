/**
 * How long the page takes to be laid out and painted once, old and new, for three screens with something in every place of them.
 *
 *   npx tsx tools/unity/front/speed.mjs     (after check.mjs, which builds the C#)
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { bring, panels, sight } from './sight.mjs';

// Before the old page puts its own `URL` in the place of Node's.
const dll = fileURLToPath(new URL('bin/Release/net8.0/Front.dll', import.meta.url));
const s = await sight(1);
const p = panels(s);
s.quiet('size', 1920, 1080, 1);
for (const [screen, name] of Object.entries({
  home: 'title screen',
  settings: 'settings',
  personnel: 'career',
})) {
  const n = p.list.findIndex((on) => s.all[on.at(-1)].getAttribute('data-screen') === screen);
  bring(s, p, n, true);
  s.quiet('time', 60, name);
}
const to = join(mkdtempSync(join(tmpdir(), 'front-')), 'speed');
writeFileSync(to, s.done().text);
execFileSync('dotnet', [dll, 'speed', to, `${to}.out`], { stdio: 'inherit' });
