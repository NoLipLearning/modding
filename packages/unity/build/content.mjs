// The calls, levels and lines for the C# rules: content/ as it is, into the folder that goes into the finished game beside the
// recordings (Replay/GameContent.cs reads it). With it goes one number for the rules, which a player says to the co-op server: it
// stays the same as long as the C# rules and the content do. Comments and the way a line is broken up don't change it.
//   node build/content.mjs [folder, else generated/streaming/content]
import { createHash } from 'node:crypto';
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const files = (folder, end) =>
  readdirSync(folder, { recursive: true })
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => f.endsWith(end))
    .sort();

export function content(to) {
  const from = resolve(here, '../../../content');
  const rules = resolve(here, '../Assets/Scripts/Rules');
  const all = createHash('sha256');
  for (const f of files(rules, '.cs'))
    all.update(f).update(readFileSync(`${rules}/${f}`, 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\s+/g, '')); // prettier-ignore
  for (const f of files(from, '.json')) all.update(f).update(JSON.stringify(JSON.parse(readFileSync(`${from}/${f}`, 'utf8')))); // prettier-ignore
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
  const number = all.digest('hex').slice(0, 12);
  writeFileSync(`${to}/rules.txt`, number);
  return number;
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log(
    `rules ${content(resolve(process.argv[2] ?? resolve(here, '../generated/streaming/content')))}`,
  );
