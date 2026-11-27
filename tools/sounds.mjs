// Lists the recorded sound effects in packages/client/public/sfx/ for the game (sfx/index.json).
// A file named <name>.<ext> or <name>_<n>.<ext> is a recording (or one variation) of that sound.
// Usage: npm run sounds
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'packages/client/public/sfx';
mkdirSync(dir, { recursive: true });
const sounds = {};
for (const f of readdirSync(dir).sort()) {
  const m = /^(.+?)(?:_\d+)?\.(mp3|m4a|ogg|wav)$/i.exec(f);
  if (!m) continue;
  (sounds[m[1]] ??= []).push(f);
}
writeFileSync(join(dir, 'index.json'), `${JSON.stringify({ sounds }, null, 1)}\n`);
const n = Object.keys(sounds).length;
console.log(`sfx/index.json: ${n} sound(s): ${Object.keys(sounds).join(', ')}`);
