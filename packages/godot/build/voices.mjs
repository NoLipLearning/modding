// Plays the call many times over with a player who says anything, notes every line somebody could say, and turns
// those recordings (and the sounds the call uses) into files Godot can play, cut to where the voice is.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../generated');
const pub = resolve(here, '../../client/public');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const seeds = (process.env.SEEDS ?? '7,8,11,12').split(',').map(Number);
const plays = Number(process.env.PLAYS ?? 24);

const box = vm.createContext({});
vm.runInContext(readFileSync(`${out}/rules.js`, 'utf8'), box);
const { rules } = box;
rules.load(readFileSync(`${out}/content.json`, 'utf8'));
const want = new Map();
let silent = 0;
const index = json(`${pub}/voice/index.json`).clips;
const trims = json(`${pub}/voice/trim.json`).clips;
const castTrim = json(`${pub}/voice/castTrim.json`);
const castLevels = json(`${pub}/voice/castLevels.json`);
const file = (id) =>
  id.startsWith('cast/') ? `${pub}/voice/${id}.m4a` : index[id] && `${pub}/voice/${index[id]}`;
const hear = (candidates) => {
  const id = candidates.find((c) => file(c) && existsSync(file(c)));
  if (id) want.set(id, file(id));
  else silent++;
};
const began = Date.now();
for (const seed of seeds)
  for (let n = 0; n < plays; n++) {
    let r = seed * 1000 + n;
    const dice = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    rules.start('traffic-stop', seed);
    let press = { yaw: Math.PI, pitch: 0 };
    let holding = 3;
    // Some players only talk, some get the taser out sooner or later, some then use it again and again.
    const tases = n % 2 ? 600 + Math.floor(dice() * 2400) : Infinity;
    for (let t = 0; t < 30 * 120; t++) {
      const p = JSON.parse(rules.tick(JSON.stringify(press)));
      const dx = p.joints[0] - p.eye[0];
      const dz = p.joints[2] - p.eye[2];
      const far = Math.hypot(dx, dz);
      press = { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(p.joints[1] - p.eye[1], far) };
      if (far > 1.3) press.move = { x: far > 6 ? -0.25 : 0, z: 1 };
      if (t > tases && holding !== 2) press.weapon = holding = 2;
      if (t > tases + 20 && t % 150 === 0) press.fire = true;
      if (p.cuff && (n % 4 === 1 || dice() < 0.02)) press.interact = true;
      if (t % 75 === 74 && p.lines.length) press.line = p.lines[Math.floor(dice() * p.lines.length)].id;
      for (const s of p.say) hear(s.clips);
      if (p.ended) break;
    }
  }
console.log(
  `${want.size} lines heard, ${silent} without a recording, ${((Date.now() - began) / 1000).toFixed(0)} s`,
);

const sounds = json(`${pub}/sfx/index.json`).sounds;
const need =
  /^(ambience|cuff|doorOpen|doorClose|engine|static|taser_|step_(road|gravel|grass)|thud|hit_yelp|cuffed_sigh|surrender|shot$|shotTail|pain_deep|winded)/;
const jobs = [];
const book = { lines: {}, sounds: {} };
mkdirSync(`${out}/sound`, { recursive: true });
let k = 0;
for (const [id, src] of want) {
  const cast = id.startsWith('cast/');
  const [from, len, gain] = trims[id] ?? [...(castTrim[id.slice(5)] ?? [0, 0]), castLevels[id.slice(5)] ?? 1];
  void cast;
  const to = `v${k++}.ogg`;
  book.lines[id] = [to, gain];
  jobs.push([src, to, from, len]);
}
for (const [name, files] of Object.entries(sounds)) {
  if (!need.test(name)) continue;
  book.sounds[name] = files.map((f) => f.replace(/\.\w+$/, '.ogg'));
  files.forEach((f, i) => jobs.push([`${pub}/sfx/${f}`, book.sounds[name][i], 0, 0]));
}
const make = ([src, to, from, len]) =>
  new Promise((ok, no) =>
    execFile(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        ...(from ? ['-ss', `${from}`] : []),
        ...(len ? ['-t', `${len + 0.05}`] : []),
        '-i',
        src,
        '-ac',
        '1',
        '-c:a',
        'libvorbis',
        '-q:a',
        '5',
        `${out}/sound/${to}`,
      ],
      (e) => (e ? no(e) : ok()),
    ),
  );
await Promise.all(
  Array.from({ length: cpus().length }, async () => {
    while (jobs.length) await make(jobs.pop());
  }),
);
writeFileSync(`${out}/sound.json`, JSON.stringify(book));
console.log('sounds', Object.keys(book.sounds).length);
