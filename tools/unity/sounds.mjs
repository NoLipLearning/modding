// Every voice line and every sound the browser game has, as Ogg Vorbis (mono, quality 5) with one sound.json, for
// the Unity version. Same layout as packages/unity/build/voices.mjs: { lines: {id: [file, gain]}, sounds: {name: [files]} }.
//
//   node tools/unity/sounds.mjs <folder> [--only=text]     needs ffmpeg with libvorbis (or FFMPEG=/path/to/it)
//
// Run it again after new recordings: only files that changed are made again. --only keeps ids that contain the text
// (a quick try; sound.json then lists only those).
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const pub = join(root, 'packages/client/public');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith('--only='))?.slice(7) ?? '';
const to = args.find((a) => !a.startsWith('--'));
if (!to) throw new Error('Say where to: node tools/unity/sounds.mjs <folder>');
const out = resolve(to);
const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
if (!execFileSync(ffmpeg, ['-hide_banner', '-encoders'], { encoding: 'utf8' }).includes('libvorbis'))
  throw new Error('This ffmpeg cannot write Ogg Vorbis (no libvorbis). Point FFMPEG at one that can.');

const index = json(`${pub}/voice/index.json`).clips;
const trims = json(`${pub}/voice/trim.json`).clips;
const castTrim = json(`${pub}/voice/castTrim.json`);
const castLevels = json(`${pub}/voice/castLevels.json`);
const cast = json(join(root, 'content/voices/cast.json')).seconds;

const book = { lines: {}, sounds: {} };
const jobs = [];
const time = (f) => statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0;
const missing = [];
const add = (src, file, from = 0, seconds = 0) => {
  if (!time(src)) {
    missing.push(src);
    return false;
  }
  if (time(`${out}/sound/${file}`) < time(src)) jobs.push([src, `${out}/sound/${file}`, from, seconds]);
  return true;
};
// The shared voices: where the voice starts, how long it lasts and how much louder it plays are measured already.
for (const [id, src] of Object.entries(index)) {
  if (!id.includes(only)) continue;
  const [from, seconds, gain] = trims[id] ?? [0, 0, 1];
  if (add(`${pub}/voice/${src}`, `${id}.ogg`, from, seconds)) book.lines[id] = [`${id}.ogg`, gain];
}
// Everybody's own voice, the wordless screams and grunts included.
for (const key of Object.keys(cast)) {
  const id = `cast/${key}`;
  if (!id.includes(only)) continue;
  if (add(`${pub}/voice/${id}.m4a`, `${id}.ogg`, ...(castTrim[key] ?? [])))
    book.lines[id] = [`${id}.ogg`, castLevels[key] ?? 1];
}
for (const [name, files] of Object.entries(json(`${pub}/sfx/index.json`).sounds)) {
  const kept = files
    .map((f) => [f, `sfx/${f.replace(/\.\w+$/, '.ogg')}`])
    .filter(([f, o]) => add(`${pub}/sfx/${f}`, o));
  if (kept.length) book.sounds[name] = kept.map(([, o]) => o);
}

const total = jobs.length;
const failed = [];
let done = 0;
const make = ([src, file, from, seconds]) =>
  new Promise((ok) => {
    mkdirSync(dirname(file), { recursive: true });
    const part = `${file}.part`;
    const cut = [...(from ? ['-ss', `${from}`] : []), ...(seconds ? ['-t', `${seconds + 0.05}`] : [])];
    const how = ['-vn', '-ac', '1', '-c:a', 'libvorbis', '-q:a', '5', '-f', 'ogg'];
    // Without `windowsHide` every one of them can open a window of its own on Windows.
    execFile(
      ffmpeg,
      ['-v', 'error', '-y', '-threads', '1', ...cut, '-i', src, ...how, part],
      { windowsHide: true },
      (e) => {
        if (e) {
          failed.push(`${src}: ${e.message}`);
          rmSync(part, { force: true });
        } else renameSync(part, file);
        if (++done % 2000 === 0) console.log(`${done} of ${total}`);
        ok();
      },
    );
  });
await Promise.all(
  Array.from({ length: cpus().length }, async () => {
    while (jobs.length) await make(jobs.pop());
  }),
);
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/sound.json`, JSON.stringify(book));
console.log(
  `${Object.keys(book.lines).length} lines, ${Object.keys(book.sounds).length} sounds, ${total} files made; ` +
    `${missing.length} listed without a file, ${failed.length} failed`,
);
for (const m of [...missing, ...failed].slice(0, 20)) console.log('  ', m);
if (failed.length) process.exitCode = 1;
