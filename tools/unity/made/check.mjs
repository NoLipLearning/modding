/**
 * Holds the sounds that Unity makes itself (packages/unity/Assets/Scripts/Made/MadeSounds.cs) against today's game.
 *   node tools/unity/made/check.mjs [folder for the sounds]        needs `dotnet` (or DOTNET=/path/to/dotnet)
 * 1. Every sound of `audio/*.ts` is asked for with the dice stuck at one half, and each call of `tone`, `noiseHit` and
 *    `noiseSwell` it makes has to be in the C# too, with the same numbers in the same order.
 * 2. Every sound is played by a real browser (sfx.ts's own three functions, copied out of the file) and by the C#, and
 *    their loudness in eight bands from low to high is compared.
 */
/* global performance, window */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build, transformSync } from 'esbuild';
import { chromium } from 'playwright';

const root = resolve(fileURLToPath(import.meta.url), '../../../..');
const audio = join(root, 'packages/client/src/audio');
const work = mkdtempSync(join(tmpdir(), 'made-'));
const out = resolve(process.argv[2] ?? join(work, 'sounds'));
mkdirSync(out, { recursive: true });

// ---- the C# side ----
writeFileSync(
  join(work, 'made.csproj'),
  `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework>
<LangVersion>9</LangVersion><EnableDefaultItems>false</EnableDefaultItems><InvariantGlobalization>true</InvariantGlobalization>
</PropertyGroup><ItemGroup><Compile Include="${root}/tools/unity/made/Program.cs"/>
<Compile Include="${root}/packages/unity/Assets/Scripts/Made/MadeSounds.cs"/></ItemGroup></Project>`,
);
console.log(
  execFileSync(process.env.DOTNET ?? 'dotnet', ['run', '-c', 'Release', '--project', work, '--', out], {
    encoding: 'utf8',
  }).trim(),
);
const mine = JSON.parse(readFileSync(join(out, 'parts.json'), 'utf8'));

// ---- today's game, with its three pieces writing down what they are asked for ----
const src = readFileSync(join(audio, 'sfx.ts'), 'utf8');
const three = ['noiseHit', 'tone', 'noiseSwell'];
const spied = three
  .reduce(
    (s, f) =>
      s.replace(
        `\nfunction ${f}(`,
        `\nfunction ${f}(_d: unknown, ...a: unknown[]) { (globalThis as any).calls.push(['${f}', ...a]); }\nfunction ${f}Real(`,
      ),
    src,
  )
  .replace(
    'let ctx: AudioContext | null = null',
    'let ctx: AudioContext | null = (globalThis as any).anything',
  )
  .replace(
    'let staticGain: GainNode | null = null',
    'let staticGain: GainNode | null = (globalThis as any).anything',
  )
  .replace(
    'let sfxBus: GainNode | null = null',
    'let sfxBus: GainNode | null = (globalThis as any).anything',
  );
const entry = `
export { sfx, synth } from '${audio}/sfx.ts';
export { toolSounds } from '${audio}/toolSounds.ts';
export { createFpvSound } from '${audio}/fpvSound.ts';
export { createSwarmSound } from '${audio}/swarmSound.ts';
export { createFleetSound } from '${audio}/fleetSound.ts';
export { createFireSound } from '${audio}/fireSound.ts';
export { boomSound } from '${audio}/boomSound.ts';
export { CRITTER_POSE } from '${root}/packages/sim/src/critters.ts';
export { raccoonEvent, raccoonChatter } from '${audio}/raccoonSounds.ts';`;
await build({
  stdin: { contents: entry, resolveDir: root, loader: 'ts' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: join(work, 'game.mjs'),
  define: { 'import.meta.env': '{}' },
  external: ['three'],
  loader: { '.json': 'json' },
  logLevel: 'error',
  plugins: [
    {
      name: 'spy',
      setup: (b) => b.onLoad({ filter: /audio\/sfx\.ts$/ }, () => ({ contents: spied, loader: 'ts' })),
    },
  ],
});
const anything = new Proxy(() => {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'baseURI' ? 'http://localhost/' : anything),
  set: () => true,
  apply: () => anything,
});
Object.assign(globalThis, { anything, calls: [] });
globalThis.document ??= anything;
globalThis.window ??= globalThis;
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.fetch = () => new Promise(() => {});
Math.random = () => 0.5;
let clock = 1e6;
performance.now = () => (clock += 1e4);
const g = await import(pathToFileURL(join(work, 'game.mjs')).href);
const at = { x: 1, y: 1, z: 1 };
const { sfx, toolSounds: tool } = g;
const fpv = (e) => g.createFpvSound().event({ at, oi: 0, ...e }, 0);
const swarm = (e) => g.createSwarmSound().event({ at, p: at, ...e });
const fires = (f) => g.createFireSound().update({ t: 1, ...f });
const crits = (e) => g.raccoonEvent({ p: at, at, ...e });
const jet = (man) => ({ man, x: 0, z: 0 });
const only = (from, to) => (c) => c.slice(from, to);
/** How each one is had from today's game, and which of its calls it is when others play along. */
const ASK = {
  carHorn: [() => sfx.carHorn()],
  whiz: [() => sfx.whiz()],
  'step:tile': [() => sfx.step('tile')],
  radioOn: [() => sfx.radio(0), only(0, 1)],
  radioOff: [() => sfx.radio(0), only(1), 0.12],
  'squelch:open': [() => sfx.squelch(true)],
  'squelch:close': [() => sfx.squelch(false)],
  boom: [() => sfx.boom(at), only(0, 2)],
  'boom:street': [() => sfx.boom(at), only(2)],
  'gate:open': [() => sfx.door(at, 'gate', true)],
  'door:wedge': [() => sfx.stickyDoor(at, 'wedge')],
  'door:slam': [() => sfx.stickyDoor(at, 'slam')],
  emsBoom: [
    () => g.boomSound({ type: 'emsBoom', at }),
    (c) => [...c.slice(0, 5), ...c.slice(8)], // sfx.boom is in the middle
  ],
  soaked: [() => g.createFireSound().event({ type: 'soaked', at }, at, 'x')],
  hydrant: [() => fires({ mess: [{ kind: 'hydrant', age: 0, x: 0, y: 0, z: 0 }] })],
  hose: [() => fires({ fireCrew: { jets: [jet(1)] } })],
  'hose:foam': [() => fires({ fireCrew: { jets: [jet(1)] }, fireWays: { foamy: true } })],
  'hose:roof': [() => fires({ fireCrew: { jets: [jet(20)] } }), only(0, 1)],
  'burningTyre:low': [() => fires({ fireWays: { tyres: [{ x: 0, z: 0, speed: 1 }] } }), only(0, 1)],
  'burningTyre:high': [() => fires({ fireWays: { tyres: [{ x: 0, z: 0, speed: 1 }] } }), only(1)],
  'raccoon:hurt': [() => crits({ type: 'critterHit' }), only(2)],
  'raccoon:dead': [() => crits({ type: 'critterHit', dead: true }), only(2)],
  'raccoon:bite': [() => crits({ type: 'critterBite' })],
  'raccoon:food': [() => crits({ type: 'critterFood' })],
  splat: [() => crits({ type: 'critterHit', body: true })],
  'splat:burst': [() => crits({ type: 'critterHit', body: true, burst: true })],
  'k9:hurt': [() => crits({ type: 'k9Hit', by: 'taser' })],
  'k9:dead': [() => crits({ type: 'k9Hit', by: 'taser', dead: true })],
  'fpv:swipe': [() => fpv({ type: 'fpvSwipe' })],
  'fpv:bump': [() => fpv({ type: 'fpvBump' })],
  'fpv:dead': [() => fpv({ type: 'fpvBump', dead: true })],
  'fpv:swat': [() => fpv({ type: 'fpvSwat' })],
  'fpv:netEmpty': [() => fpv({ type: 'fpvNet', left: -1 })],
  'fpv:net': [() => fpv({ type: 'fpvNet', left: 1 })],
  'fpv:netHit': [() => fpv({ type: 'fpvNet', left: 1, si: 0 })],
  'fpv:bonk': [() => fpv({ type: 'fpvBonk' })],
  'fpv:pop': [() => fpv({ type: 'fpvPop' })],
  'fpv:armed': [() => fpv({ type: 'fpvPhase', to: 'fly' })],
  'swarm:hit': [() => swarm({ type: 'swarmHit' })],
  'swarm:boom': [() => swarm({ type: 'swarmBoom', kind: 0 })],
  'swarm:boomBig': [() => swarm({ type: 'swarmBoom', kind: 2 })],
  'swarm:boomScrap': [() => swarm({ type: 'swarmBoom', what: 'scrap' })],
  'swarm:boomTank': [() => swarm({ type: 'swarmBoom', what: 'tank' })],
  'swarm:boomMachine': [() => swarm({ type: 'swarmBoom', what: 'generator' })],
  'swarm:wave': [() => swarm({ type: 'swarmWave' })],
  'swarm:trialOver': [() => swarm({ type: 'swarmClear', n: 1 })],
  'swarm:clear': [() => swarm({ type: 'swarmClear', n: 2 })],
  'swarm:supply': [() => swarm({ type: 'swarmSupply' })],
  'swarm:unplug': [() => swarm({ type: 'swarmUnplug' })],
  'swarm:lost': [() => swarm({ type: 'swarmEnd' })],
};
// The ones a whole picture is needed for.
const chat = (pose) => () =>
  g.raccoonChatter({ up: [0, 0, 0, 0, 0, pose, 0] }, (clock += 100), { x: 0, z: 0 });
ASK['raccoon:chitter'] = [chat(-1), only(0, -1)];
ASK['raccoon:chitterWild'] = [chat(g.CRITTER_POSE.run), only(0, -1)];
ASK['raccoon:rustle'] = [chat(-1), only(-1)];
ASK['fleet:rotors'] = [() => g.createFleetSound().update({ t: 0, fleet: { drones: [{ pos: at }] } })];
ASK['fleet:weld'] = [
  () => g.createFleetSound().update({ t: 0, fleet: { drones: [{ pos: at, fixing: 1 }] } }),
  only(3),
];
const fly = (over) => ({
  t: 0,
  fpv: { phase: 'fly', throttle: 0, speed: 0, snow: 0, battery: 0.1, pos: at, ...over },
});
ASK['fpv:battery'] = [() => g.createFpvSound().update(fly({}), 0), only(-1)];
const wave = (over, one) => ({
  t: 5,
  swarm: { phase: 'wave', n: 2, at: 0, hp: 100, list: one ?? [], ...over },
});
const buzz = (f) => () => g.createSwarmSound().update(f, { x: 0, y: 0, z: 0 });
ASK['swarm:pass'] = [buzz(wave({}, [1, 0, 1, 1, 1, 20, 0, 20, 0, 0, 0, 0, 0, 0])), only(0, 2)];
ASK['swarm:dive'] = [buzz(wave({}, [1, 1, 9, 9, 9, 0, 0, 0, 3, 0, 0, 0, 0, 0])), only(0, 5)];
ASK['swarm:alarm'] = [buzz(wave({ hp: 10 })), only(-1)];
ASK['swarm:generators'] = [buzz(wave({ gens: 1 }))];
ASK['swarm:deluge'] = [buzz(wave({ deluge: 1 }))];
for (const n of Object.keys(mine)) {
  if (ASK[n]) continue;
  const [kind, what, on] = n.split(':');
  if (kind === 'tool') ASK[n] = [() => tool[what](on ?? at, at)];
  else if (sfx[n]) ASK[n] = [() => sfx[n](at)];
}

/** Every call with all its numbers, the ones left out filled in. */
const full = ([f, ...a], less = 0) => {
  if (f === 'tone') return ['tone', a[0], a[1], a[2], a[3] ?? 'sine', a[4] || 0, a[5] ?? 0];
  if (f === 'noiseHit')
    return ['hit', a[0], a[1], Math.max(40, a[2]), a[3], a[4] ?? 'lowpass', a[5] ?? 0.7, (a[6] ?? 0) - less];
  return ['swell', ...a];
};
const same = (a, b) =>
  a.length === b.length && a.every((x, i) => (typeof x === 'number' ? Math.abs(x - b[i]) < 1e-9 * Math.max(1, Math.abs(x)) : x === b[i])); // prettier-ignore
let bad = 0;
for (const [n, [parts]] of Object.entries(mine)) {
  const [ask, pick = (c) => c, less = 0] = ASK[n] ?? [];
  if (!ask) {
    bad++;
    console.log(`✗ ${n}: today's game has no such sound`);
    continue;
  }
  globalThis.calls = [];
  ask();
  const want = pick(globalThis.calls).map((c) => full(c, less));
  if (want.length !== parts.length || !want.every((w, i) => same(w, parts[i]))) {
    bad++;
    console.log(`✗ ${n}\n  browser ${JSON.stringify(want)}\n  unity   ${JSON.stringify(parts)}`);
  }
}
console.log(
  `${Object.keys(mine).length - bad} of ${Object.keys(mine).length} sounds have exactly the browser's numbers`,
);

// ---- by ear, so to speak ----
const functions = three.map((f) => {
  const from = src.indexOf(`\nfunction ${f}(`);
  return src.slice(from, src.indexOf('\n}\n', from) + 3);
});
const swell = src
  .match(/export const SWELL_S[^;]*;[\s\S]*?export const SWELL =[^;]*;/)[0]
  .replaceAll('export ', '');
const player = transformSync(
  `let ctx, noise; ${swell} ${functions.join('')}
  window.play = async (parts, seconds) => {
    ctx = new OfflineAudioContext(1, Math.ceil(seconds * 48000), 48000);
    noise = ctx.createBuffer(1, 96000, 48000);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const to = ctx.createGain();
    to.connect(ctx.destination);
    for (const [f, ...a] of parts) ({ tone, hit: noiseHit, swell: noiseSwell })[f](to, ...a);
    return Array.from((await ctx.startRendering()).getChannelData(0));
  };`,
  { loader: 'ts' },
).code;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<p>');
await page.addScriptTag({ content: player });
/** Loudness (dB) in eight bands, each an octave and more, by a plain Fourier sum over windows. */
const bands = (x) => {
  const N = 2048;
  const e = new Float64Array(8);
  for (let s = 0; s < Math.max(1, x.length - N / 2); s += N / 2) {
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = (x[s + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    fft(re, im);
    for (let k = 1; k < N / 2; k++) {
      const hz = (k * 48000) / N;
      const b = Math.min(7, Math.max(0, Math.floor(Math.log2(hz / 60))));
      e[b] += re[k] ** 2 + im[k] ** 2;
    }
  }
  return e;
};
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j], im[i], im[j]] = [re[j], re[i], im[j], im[i]];
  }
  for (let len = 2; len <= n; len <<= 1)
    for (let i = 0; i < n; i += len)
      for (let k = 0; k < len / 2; k++) {
        const a = (-2 * Math.PI * k) / len;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const j = i + k + len / 2;
        const [x, y] = [re[j] * c - im[j] * s, re[j] * s + im[j] * c];
        [re[j], im[j], re[i + k], im[i + k]] = [re[i + k] - x, im[i + k] - y, re[i + k] + x, im[i + k] + y];
      }
}
const load = (n) => {
  const b = readFileSync(join(out, `${n.replaceAll(':', '_')}.f32`));
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
};
const rows = [];
/**
 * The browser plays a tone's first 3 ms or less at 440 Hz when it starts between two of its blocks of 128 samples. That
 * is a fluke of when it was asked, not the sound: here they start on a block.
 */
const onTime = ([k, ...a]) =>
  k === 'swell' ? [k, ...a] : [k, ...a.slice(0, -1), Math.round(a.at(-1) * 375) / 375 || 0];
// Six throws of the dice, the same ones for both; only the noise itself is each side's own.
for (const [n, throws] of Object.entries(mine)) {
  const sum = [new Float64Array(8), new Float64Array(8)];
  for (let seed = 1; seed <= 6; seed++) {
    const x = load(`${n}.${seed}`);
    const y = await page.evaluate(
      ([p, s]) => window.play(p, s),
      [throws[seed].map(onTime), x.length / 48000],
    );
    [x, y].forEach((v, k) => bands(v).forEach((e, i) => (sum[k][i] += e)));
  }
  const total = sum.map((s) => s.reduce((a, b) => a + b));
  // Only the bands one can hear next to the loudest.
  const off = sum[0].map((e, i) =>
    sum[1][i] < total[1] * 0.01 && e < total[0] * 0.01 ? 0 : 10 * Math.log10(e / sum[1][i]),
  );
  rows.push({ n, all: 10 * Math.log10(total[0] / total[1]), worst: Math.max(...off.map(Math.abs)) });
}
await browser.close();
rows.sort((a, b) => b.worst - a.worst);
const f = (x) => x.toFixed(1);
console.log(`loudness: at most ${f(Math.max(...rows.map((r) => Math.abs(r.all))))} dB off as a whole`);
console.log(
  'most off in one band:',
  rows
    .slice(0, 8)
    .map((r) => `${r.n} ${f(r.worst)}`)
    .join(', '),
  'dB',
);
process.exit(bad || rows.some((r) => Math.abs(r.all) > 2) ? 1 : 0);
