// The browser game's menus in Unity beside the browser's own. Both run the same code; the browser is Chromium, and the Unity
// side is the engine and the painter it uses. Needs .NET 8 (DOTNET=path to dotnet); no Unity.
//   npx tsx tools/unity/menus/check.mjs [folder] [lobby | screens [name] | career | films | display | mic | side | together | whole [part]]     pictures go to the folder: browser, Unity, and what differs
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { career } from './career.mjs';
import { display } from './display.mjs';
import { mic } from './mic.mjs';
import { rolls } from './rolls.mjs';
import { lobby } from './lobby.mjs';
import { OLD_HAND, screens } from './screens.mjs';
import { side } from './side.mjs';
import { sides } from './sides.mjs';
import { together } from './together.mjs';
import { whole } from './whole.mjs';

const out = resolve(process.argv[2] ?? mkdtempSync(join(tmpdir(), 'menus-')));
const what = process.argv[3];
mkdirSync(out, { recursive: true });
let bad = 0;
const say = (ok, text) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${text}`);
};
const q = JSON.stringify;
const two = await sides(out, say);
const everybody = [];
try {
  if (!what || what === 'lobby') await lobby(two, say, everybody, out);
  if (!what || what === 'screens') await screens(two, say, everybody, process.argv[4]);
  if (!what || what === 'films') await rolls(two, say, everybody);
  if (!what || what === 'display') await display(two, say, everybody, out);
  if (!what || what === 'mic') await mic(two, say, everybody);
  if (!what || what === 'side') await side(two, say, everybody);
  if (!what || what === 'career') await career(two, say, everybody, OLD_HAND);
  if (!what || what === 'together') await together(two, say, everybody, out);
  // Only when asked for: it takes a while.
  if (what === 'whole') await whole(two, say, everybody, process.argv[4]);
  for (const x of everybody.filter((x) => x.saves)) {
    const { layout, paint, rules } = JSON.parse(x.missed ?? (await x.ask('game.missing()')));
    const missing = [...layout, ...paint, ...rules];
    say(
      !missing.length,
      `${x.name}: nothing in the style sheet it could not do ${missing.length ? q(missing) : ''}`,
    );
    if (!x.gone) console.log(`     ${await x.ask('times()')}; ${await x.ask('painted()')}`);
  }
  const errors = everybody.flatMap((x) => x.errors.map((e) => `${x.name}: ${e}`));
  say(!errors.length, `errors: ${errors.length} ${errors.slice(0, 3).join(' ')}`);
} catch (e) {
  say(false, e.stack);
  // What was on the screens then.
  for (const [i, x] of everybody.entries())
    if (!x.gone) await x.shot(`${out}/failed-${i}.png`).catch(() => {});
} finally {
  for (const x of everybody) if (!x.gone) await x.quit();
  await two.close();
}
console.log(out);
process.exit(bad ? 1 : 0);
