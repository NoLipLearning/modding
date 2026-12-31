// Does a name of some other script get in the way? Unity compiles all scripts together, and a name of `PaidLeave` wins over one that a file
// got with `using`. This builds one of the checkers beside this with the names of all the scripts it leaves out, as empty classes.
// (The idea is front/others.mjs's; this one works for any checker.)
//   node tools/unity/names.mjs carpaint items hands
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const scripts = resolve(here, '../../packages/unity/Assets/Scripts');
const dotnet = process.env.DOTNET ?? 'dotnet';
const TYPE = /^ {4}(?:(?:public|internal|static|sealed|abstract|partial|unsafe|readonly|ref) )*(?:class|struct|interface|enum|delegate [\w.<>[\],]+) (\w+)(<[\w, ]+>)?/gm; // prettier-ignore
const all = readdirSync(scripts, { recursive: true })
  .filter((f) => f.endsWith('.cs'))
  .map((f) => join(scripts, f));
const compiled = (project) =>
  JSON.parse(execFileSync(dotnet, ['build', project, '-getItem:Compile'], { encoding: 'utf8', maxBuffer: 1e8 }))
    .Items.Compile.map((c) => c.FullPath); // prettier-ignore

let bad = 0;
for (const name of process.argv.slice(2)) {
  const project = join(here, name, `${readdirSync(join(here, name)).find((f) => f.endsWith('.csproj'))}`);
  const mine = new Set([...compiled(project), ...compiled(join(here, 'rules-check/Rules.csproj'))]);
  const [names, taken] = [new Set(), new Set()];
  for (const f of all) {
    const text = readFileSync(f, 'utf8');
    if (/^namespace ([\w.]+)/m.exec(text)?.[1] !== 'PaidLeave') continue;
    for (const m of text.matchAll(TYPE)) (mine.has(f) ? taken : names).add(m[1] + (m[2] ?? ''));
  }
  const left = [...names].filter((n) => !taken.has(n));
  const dir = mkdtempSync(join(tmpdir(), 'names-'));
  writeFileSync(join(dir, 'Names.cs'), `namespace PaidLeave\n{\n${left.map((n) => `    class ${n} { }`).join('\n')}\n}\n`); // prettier-ignore
  try {
    execFileSync(dotnet, ['build', project, '-o', join(dir, 'bin'), '-v', 'q', '--nologo', `-p:CustomAfterMicrosoftCommonTargets=${more(dir)}`], { encoding: 'utf8' }); // prettier-ignore
    console.log(`${name}: none of ${left.length} other names is in the way`);
  } catch (e) {
    bad++;
    console.log(
      `${name}:\n${[...new Set(`${e.stdout}`.split('\n').filter((l) => l.includes('error')))].join('\n')}`,
    );
  }
}
function more(dir) {
  const file = join(dir, 'names.targets');
  writeFileSync(file, `<Project><ItemGroup Condition="'$(MSBuildProjectName)' != 'Rules'"><Compile Include="${join(dir, 'Names.cs')}" /></ItemGroup></Project>`); // prettier-ignore
  return file;
}
process.exit(bad ? 1 : 0);
