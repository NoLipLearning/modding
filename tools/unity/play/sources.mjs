// Which file of the browser game every recording of the Unity version is made from.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** Every recording by the name it has in Unity: which file of the browser game, from where, how long. */
export function sources(to) {
  const json = (f) => JSON.parse(readFileSync(`${root}/${f}`, 'utf8'));
  const all = {};
  const trims = json('packages/client/public/voice/trim.json').clips;
  for (const [id, file] of Object.entries(json('packages/client/public/voice/index.json').clips))
    all[`${id}.ogg`] = [`voice/${file}`, ...(trims[id] ?? [0, 0]).slice(0, 2)];
  const cut = json('packages/client/public/voice/castTrim.json');
  for (const key of Object.keys(json('content/voices/cast.json').seconds))
    all[`cast/${key}.ogg`] = [`voice/cast/${key}.m4a`, ...(cut[key] ?? [0, 0])];
  for (const files of Object.values(json('packages/client/public/sfx/index.json').sounds))
    for (const f of files) all[`sfx/${f.replace(/\.\w+$/, '.ogg')}`] = [`sfx/${f}`, 0, 0];
  mkdirSync(to, { recursive: true });
  writeFileSync(`${to}/from.json`, JSON.stringify(all));
}
