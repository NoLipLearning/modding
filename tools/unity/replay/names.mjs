// Unity compiles all of Assets/Scripts together, this check only part of it. A class out there with the name of one that
// is used here would only show in Unity, so every such name gets an empty class here: lib/obj/Names.cs.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const scripts = fileURLToPath(new globalThis.URL('../../../packages/unity/Assets/Scripts/', import.meta.url));
const here =
  /^(ReplayCamera\.cs|Views\/SuitPuffs\.cs|Store\/Store\.cs|Core\/Doors\.cs|(Front|Replay|Online|Talk|Audio|Planner)\/(?!.*(Unity|Host)\.cs$).*)$/;
const names = new Map();
const known = new Set();
for (const f of readdirSync(scripts, { recursive: true }).map((x) => x.replaceAll('\\', '/'))) {
  // The rules are an assembly of their own, and this check builds the real one (lib/Lib.csproj).
  if (!f.endsWith('.cs') || f.startsWith('Rules/')) continue;
  const text = readFileSync(scripts + f, 'utf8');
  const space = /^namespace ([\w.]+)/m.exec(text)?.[1] ?? '';
  // Only what stands directly in the namespace: four spaces in, or none without a namespace.
  const type = new RegExp(
    `^${space ? '    ' : ''}(?:(?:public|internal|sealed|static|abstract|partial|readonly|unsafe) )*(class|struct|interface|enum) (\\w+)(<)?`,
    'gm',
  );
  for (const [, , name, generic] of text.matchAll(type)) {
    if (generic) continue;
    const full = space + '.' + name;
    if (here.test(f)) known.add(full);
    else names.set(full, [space, name]);
  }
}
// What the replay asks the town for, answered as by a call on its own.
const asked = {
  'PaidLeave.Town.TimeOfDay': 'public static string RenderTime() => null;',
  'PaidLeave.Town.Hung': /public const string .*;/.exec(readFileSync(scripts + 'Town/Hung.cs', 'utf8'))[0],
};
const out = [...names]
  .filter(([full]) => !known.has(full))
  .map(([full, [space, name]]) =>
    space
      ? `namespace ${space} { public class ${name} { ${asked[full] ?? ''} } }`
      : `public class ${name} { }`,
  );
mkdirSync(new globalThis.URL('lib/obj/', import.meta.url), { recursive: true });
writeFileSync(new globalThis.URL('lib/obj/Names.cs', import.meta.url), out.join('\n') + '\n');
