/* global URL */
/**
 * The names every other script of the Unity project has in the namespaces this folder's code sits in, as empty classes.
 * Unity compiles all of them together, and a name of `PaidLeave` wins over one a file here got with `using`: with these in
 * the build, such a clash shows here first. (FilmFile did it once.)
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = fileURLToPath(new URL('../../../packages/unity/Assets/Scripts', import.meta.url));
/** What Front.csproj compiles itself. */
const ours = (f) =>
  (f.startsWith('Front/') && !f.endsWith('Unity.cs')) ||
  (f.startsWith('Hud/') && f !== 'Hud/HudUnity.cs') ||
  f.startsWith('Planner/') ||
  ['Core/Doors.cs', 'Store/Store.cs'].includes(f);

export function writeOthers(to) {
  const files = readdirSync(scripts, { recursive: true })
    .map((f) => relative(scripts, join(scripts, f)).replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.cs'));
  const [names, spaces, taken] = [new Set(), new Set(), new Set()];
  for (const f of files) {
    const text = readFileSync(join(scripts, f), 'utf8');
    const space = /^namespace ([\w.]+)/m.exec(text)?.[1] ?? '';
    if (space.startsWith('PaidLeave.')) spaces.add(space);
    if (space !== 'PaidLeave') continue;
    for (const m of text.matchAll(
      /^ {4}(?:(?:public|internal|static|sealed|abstract|partial|unsafe|readonly|ref) )*(?:class|struct|interface|enum|delegate [\w.<>[\],]+) (\w+)(<[\w, ]+>)?/gm,
    ))
      (ours(f) ? taken : names).add(m[1] + (m[2] ?? ''));
  }
  const types = [...names].filter((n) => !taken.has(n)).map((n) => `    class ${n} { }`);
  const inner = [...spaces].map((s) => `namespace ${s} { class NamesOnly { } }`);
  mkdirSync(join(to, 'obj'), { recursive: true });
  writeFileSync(
    join(to, 'obj/Others.cs'),
    `namespace PaidLeave\n{\n${types.join('\n')}\n}\n${inner.join('\n')}\n`,
  );
  return types.length;
}
