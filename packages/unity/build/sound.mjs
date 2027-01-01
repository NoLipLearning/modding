// The lists today's sound code reads (voice/index.json and the rest), for the recordings tools/unity/sounds.mjs made:
// those are Ogg files, already cut to where the voice is. They go beside the recordings, for Assets/Scripts/Sound.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const pub = resolve(dirname(fileURLToPath(import.meta.url)), '../../client/public');
const json = (f) => JSON.parse(readFileSync(`${pub}/${f}`, 'utf8'));
const only = (o, keep) => Object.fromEntries(Object.entries(o).filter(([k, v]) => keep(k, v)));

/** `there`: whether a recording is in the folder, by its name in it. Prints nothing; returns how many lines it lists. */
export function writeLists(to, there = (f) => existsSync(`${to}/${f}`)) {
  const clips = only(json('voice/index.json').clips, (id) => there(`${id}.ogg`));
  const trims = json('voice/trim.json');
  const cast = (key) => there(`cast/${key}.ogg`);
  const save = (f, what) => {
    mkdirSync(dirname(`${to}/${f}`), { recursive: true });
    writeFileSync(`${to}/${f}`, JSON.stringify(what));
  };
  save('index.json', { clips: Object.fromEntries(Object.keys(clips).map((id) => [id, `${id}.ogg`])) });
  const cut = Object.entries(trims.clips).filter(([id]) => clips[id]);
  save('trim.json', { ...trims, clips: Object.fromEntries(cut.map(([id, [, s, g]]) => [id, [0, s, g]])) });
  save('castLevels.json', only(json('voice/castLevels.json'), cast));
  const own = Object.entries(only(json('voice/castTrim.json'), cast));
  save('castTrim.json', Object.fromEntries(own.map(([key, [, s]]) => [key, [0, s]])));
  const sfx = {};
  for (const [name, files] of Object.entries(json('sfx/index.json').sounds)) {
    const kept = files.map((f) => f.replace(/\.\w+$/, '.ogg')).filter((f) => there(`sfx/${f}`));
    if (kept.length) sfx[name] = kept;
  }
  save('sfx/index.json', { sounds: sfx });
  // What the browser game has inside its code, for the sounds in C#: who has takes of their own, and how words look on lips.
  const src = (f) => JSON.parse(readFileSync(resolve(pub, '../..', f), 'utf8'));
  save('cast.json', src('../content/voices/cast.json'));
  save('lipModel.json', src('client/src/audio/lipModel.json'));
  save('lipWords.json', src('client/src/audio/lipWords.json'));
  return Object.keys(clips).length;
}
