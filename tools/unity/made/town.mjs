/**
 * Holds the town's background sounds in Unity (packages/unity/Assets/Scripts/Made/TownSounds.cs) against today's game.
 *   node tools/unity/made/town.mjs [folder for the sounds]        needs `dotnet` (or DOTNET=/path/to/dotnet)
 * Today's own soundZones.ts runs unchanged in a real browser, its clock and timers driven by the sound itself; the C# gets
 * the same throws of the dice and the same steps. So the two waves can be laid on top of each other, sample by sample:
 * each of the 18 kinds by itself, then a walk past every spot of the real town with nightfall and a menu on the way.
 * A tone may start one sample later there, which is 13% of a wave at most; a real mistake gives 50% and more.
 * Two flukes of the browser are left out of the C# on purpose:
 * - A tone that starts between two of its blocks of 128 samples plays its first 3 ms or less at 440 Hz. Here each tone is
 *   told its pitch beforehand, which cures that.
 * - A spot's fading in stands still while nothing sounds in it, so its first chirp can be up to 5 dB too soft. Here a hum
 *   far below hearing keeps it going.
 */
/* global window, OfflineAudioContext */
import { execFileSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const root = resolve(fileURLToPath(import.meta.url), '../../../..');
const work = mkdtempSync(join(tmpdir(), 'town-'));
const out = resolve(process.argv[2] ?? join(work, 'sounds'));
mkdirSync(out, { recursive: true });

const EVERY = 1024; // samples between two frames
const frames = (s) => Math.ceil((s * 48000) / EVERY);
const source = readFileSync(join(root, 'packages/client/src/audio/soundZones.ts'), 'utf8');
const kinds = [...source.matchAll(/^ {6}case '(\w+)'/gm)].map((m) => m[1]);
const town = JSON.parse(readFileSync(join(root, 'content/levels/neighborhood.json'), 'utf8')).sounds;
for (const k of town.flatMap((z) => [...z.day, ...z.night]))
  if (!kinds.includes(k)) throw new Error(`${k} is in the town but not in soundZones.ts`);

let s = 7;
const roll = () => (s = (s * 48271) % 2147483647) / 2147483647;
const runs = kinds.map((k) => ({
  name: k,
  zones: [{ at: { x: 0, z: 0 }, r: 10, day: [k], night: [k] }],
  walk: Array.from({ length: frames(k === 'cheer' ? 130 : k === 'phone' ? 70 : 40) }, () => [0, 0, 1, 1]),
}));
// The walk: the real spots with loops that need no dice on the way, since two that throw at once may swap throws.
const steady = ['hum', 'buzz', 'water', 'wind', 'engine'];
const walk = [];
const stops = town.map((z) => z.at);
for (let i = 1; i < stops.length; i++) {
  const n = frames(5);
  for (let k = 0; k < n; k++) {
    const x = stops[i - 1].x + ((stops[i].x - stops[i - 1].x) * k) / n;
    const z = stops[i - 1].z + ((stops[i].z - stops[i - 1].z) * k) / n;
    walk.push([x, z, i < stops.length / 2 ? 1 : 0, i % 5 === 3 && k < n * 0.2 ? 0 : 1]);
  }
}
runs.push({
  name: 'walk',
  zones: town.map((z, i) => ({ ...z, day: [steady[i % 5]], night: [steady[(i + 2) % 5], 'hum'] })),
  walk,
});
const asked = { every: EVERY, dice: Array.from({ length: 4000 }, roll), runs };
writeFileSync(join(out, 'town.json'), JSON.stringify(asked));

// ---- the C# side ----
const made = join(root, 'packages/unity/Assets/Scripts/Made');
writeFileSync(
  join(work, 'town.csproj'),
  `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework>
<LangVersion>9</LangVersion><EnableDefaultItems>false</EnableDefaultItems><InvariantGlobalization>true</InvariantGlobalization>
</PropertyGroup><ItemGroup><Compile Include="${root}/tools/unity/made/Town.cs"/><Compile Include="${made}/*.cs"/></ItemGroup></Project>`,
);
console.log(
  execFileSync(process.env.DOTNET ?? 'dotnet', ['run', '-c', 'Release', '--project', work, '--', out], {
    encoding: 'utf8',
  }).trim(),
);

// ---- today's game ----
const bundle = await build({
  stdin: {
    contents: `export { startSoundZones } from '${root}/packages/client/src/audio/soundZones.ts';`,
    loader: 'ts',
    resolveDir: root,
  },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'game',
  plugins: [
    {
      name: 'stage',
      setup: (b) =>
        b.onLoad({ filter: /audio\/sfx\.ts$/ }, () => ({
          contents:
            'export const audioGraph = () => window.graph; export const sceneLevels = () => ({ scene: window.scene });',
          loader: 'ts',
        })),
    },
  ],
});
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<p>');
await page.addScriptTag({ content: bundle.outputFiles[0].text });
await page.evaluate(() => {
  window.play = async ({ zones, walk }, every, dice) => {
    const ctx = new OfflineAudioContext(1, walk.length * every, 48000);
    window.graph = { ctx, sfx: ctx.destination };
    const awake = ctx.createConstantSource();
    awake.offset.value = 1e-7;
    awake.start();
    const { connect } = window.AudioNode.prototype;
    ctx.createOscillator = () => {
      const o = new window.OscillatorNode(ctx);
      const set = o.frequency.setValueAtTime.bind(o.frequency);
      o.frequency.setValueAtTime = (f, t) => (set(f, ctx.currentTime), set(f, t));
      return o;
    };
    ctx.createGain = () => {
      const g = new window.GainNode(ctx);
      g.connect = (to) => {
        if (to === ctx.destination) connect.call(awake, g);
        return connect.call(g, to);
      };
      return g;
    };
    let thrown = 0;
    Math.random = () => dice[thrown++ % dice.length];
    let timers = [];
    let id = 0;
    const now = () => Math.round(ctx.currentTime * 48000);
    window.setTimeout = (fn, ms) => {
      timers.push({ id: ++id, fn, at: Math.ceil(Math.floor(now() + ms * 48) / 128) * 128 });
      return id;
    };
    window.clearTimeout = (i) => (timers = timers.filter((t) => t.id !== i));
    let day = true;
    const town = window.game.startSoundZones({ sounds: zones }, () => day);
    const step = () => {
      const t = now();
      for (;;) {
        const due = timers.filter((x) => x.at <= t).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        timers = timers.filter((x) => x !== due);
        due.fn();
      }
      if (t % every === 0) {
        const [x, z, d, world] = walk[t / every];
        ctx.listener.positionX.value = x;
        ctx.listener.positionZ.value = z;
        day = d === 1;
        window.scene = world ? 'world' : 'menu';
        town.update(every / 48000);
      }
      const next = Math.min(
        ...timers.map((x) => Math.max(x.at, t + 128)),
        (Math.floor(t / every) + 1) * every,
      );
      if (next < walk.length * every) ctx.suspend(next / 48000).then(() => (step(), ctx.resume()));
    };
    step();
    const d = new Float32Array((await ctx.startRendering()).getChannelData(0));
    let text = '';
    const bytes = new Uint8Array(d.buffer);
    for (let i = 0; i < bytes.length; i += 32768)
      text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return window.btoa(text);
  };
});
const floats = (b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const power = (x) => x.reduce((sum, v) => sum + v * v, 0);
let bad = 0;
for (const run of runs) {
  const text = await page.evaluate(([r, e, d]) => window.play(r, e, d), [run, EVERY, asked.dice]);
  const bytes = Buffer.from(text, 'base64');
  writeFileSync(join(out, `town_${run.name}.browser.f32`), bytes);
  const theirs = floats(bytes);
  const mine = floats(readFileSync(join(out, `town_${run.name}.f32`)));
  const db = 10 * Math.log10(power(mine) / power(theirs));
  const wave = Math.sqrt(power(mine.map((v, i) => v - theirs[i])) / power(theirs));
  const ok = mine.length === theirs.length && Math.abs(db) < 0.1 && wave < 0.15;
  if (!ok) bad++;
  console.log(
    `${ok ? '✓' : '✗'} ${run.name.padEnd(9)} ${db.toFixed(2)} dB off, waves ${(wave * 100).toFixed(1)}% apart`,
  );
}
await browser.close();
console.log(bad ? `${bad} of ${runs.length} differ` : `all ${kinds.length} kinds and the walk match`);
process.exit(bad ? 1 : 0);
