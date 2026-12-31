/**
 * The C# front end (packages/unity/Assets/Scripts/Front) beside the browser game's own files. Every part makes its questions,
 * answers them with the TypeScript, has the C# answer the same ones, and compares to the last letter.
 *
 *   npx tsx tools/unity/front/check.mjs            every part, side by side
 *   npx tsx tools/unity/front/check.mjs js saves   only these
 *
 * A part is `parts/<name>.mjs` with `export const ask = async () => ({ text, want })` (or `check(got)` instead of `want`), and a class in *Part.cs that Main.cs knows.
 */
import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const here = fileURLToPath(new URL('.', import.meta.url));
const only = process.argv.slice(2);
const parts = readdirSync(join(here, 'parts')).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).filter((p) => !only.length || only.includes(p)); // prettier-ignore
execFileSync('dotnet', ['build', join(here, 'Front.csproj'), '-c', 'Release', '-v', 'q', '--nologo'], { stdio: 'inherit' }); // prettier-ignore
const to = mkdtempSync(join(tmpdir(), 'front-'));
const run = promisify(execFile);

/** The first place where two answers part. */
function differ(a, b, at = '') {
  if (Object.is(a, b)) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    if (Array.isArray(a) !== Array.isArray(b)) return `${at}: a list against none`;
    const [ka, kb] = [Object.keys(a), Object.keys(b)];
    for (const k of ka) {
      if (!(k in b)) return `${at}.${k}: only in the old one`;
      const d = differ(a[k], b[k], `${at}.${k}`);
      if (d) return d;
    }
    const more = kb.find((k) => !(k in a));
    return more === undefined ? null : `${at}.${more}: only in the new one`;
  }
  return `${at}: old ${JSON.stringify(a)?.slice(0, 200)}, new ${JSON.stringify(b)?.slice(0, 200)}`;
}
const count = (v) => (v && typeof v === 'object' ? Object.values(v).reduce((n, x) => n + count(x), 0) : 1);

const bad = await Promise.all(
  parts.map(async (name) => {
    const part = await import(pathToFileURL(join(here, 'parts', `${name}.mjs`)).href);
    const { text, want, check } = await part.ask();
    const [i, o] = [join(to, `${name}.in`), join(to, `${name}.out`)];
    writeFileSync(i, text);
    try {
      await run('dotnet', [join(here, 'bin/Release/net8.0/Front.dll'), name, i, o], { maxBuffer: 1e8 });
    } catch (e) {
      console.log(`${name}: STOPPED ${e.stderr?.slice(0, 1500)}`);
      return true;
    }
    const got = JSON.parse(readFileSync(o, 'utf8'));
    const d = check ? check(got) : differ(JSON.parse(JSON.stringify(want)), got);
    console.log(d ? `${name}: DIFFERENT ${d}` : `${name}: the same, ${count(got)} answers`);
    return !!d;
  }),
);
process.exit(bad.some(Boolean) ? 1 : 0);
