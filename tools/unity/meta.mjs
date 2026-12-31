// Gives every new C# file and folder under Assets/Scripts the small .meta file Unity wants. The number comes from the path, so it stays the same.
//   node tools/unity/meta.mjs Items Sculpt
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const root = fileURLToPath(new URL('../../packages/unity/Assets/Scripts', import.meta.url));
const mark = (path) => {
  if (existsSync(`${path}.meta`)) return;
  const guid = createHash('md5').update(relative(root, path)).digest('hex');
  writeFileSync(`${path}.meta`, `fileFormatVersion: 2\nguid: ${guid}\n`);
};
const walk = (dir) => {
  mark(dir);
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith('.cs')) mark(path);
  }
};
for (const name of process.argv.slice(2)) walk(join(root, name));
