/**
 * The moving pictures on the Real Calls cards: short silent loops of each call, filmed in the real game.
 *   node tools/film/cards.mjs                          every card (about a minute each)
 *   node tools/film/cards.mjs real-raccoon-flood       only this one
 *   node tools/film/cards.mjs real-raccoon-flood --draft   few pictures a second, into film-out only
 *   node tools/film/cards.mjs real-raccoon-flood --cut     only cut the last films together again (after changing `y`)
 *
 * Writes packages/client/public/menu/calls/ID.webm, and ID.webp (its first picture, shown until the film
 * runs and to people who switched motion off). Pick moments that make somebody want to press Play, and
 * stop before the call gives its ending away. A new Real Call needs a line in CARDS.
 */
/* global window */
import { execFileSync, spawnSync } from 'node:child_process';

/**
 * One officer who stands `gap` metres from somebody, or beside them (`left` and `ahead` in metres, for a
 * car window), looks at them (or at the spot `look`), and takes the choices that lead to `picks` ('first': always the first one).
 * Sent into the page as text.
 */
function officer({ who = 'driver', gap, left, ahead = 0, picks = [], pitch = -0.1, look }) {
  const ci = window.__ci;
  const go = ci.advance;
  ci.advance = (s) => {
    const w = ci.world();
    const p = who === 'driver' ? w.driver : w.civilians.find((c) => c.id === who);
    const o = w.officer.pos;
    if (left !== undefined) {
      const [a, b] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      Object.assign(o, { x: p.pos.x + a * ahead + b * left, z: p.pos.z + b * ahead - a * left });
    }
    const d = Math.hypot(p.pos.x - o.x, p.pos.z - o.z) || 1;
    if (gap && d > gap) {
      const k = Math.min(1, (d - gap) / d);
      o.x += (p.pos.x - o.x) * k;
      o.z += (p.pos.z - o.z) * k;
    }
    const at = look ?? p.pos;
    ci.input({ yaw: Math.atan2(o.x - at.x, o.z - at.z), pitch });
    const on = w.scene && w.incident.scenes[w.scene.on];
    const node = on?.nodes.find((n) => n.id === w.scene.node);
    const i = node?.fork?.choices.findIndex((c) => picks === 'first' || picks.includes(c.next)) ?? -1;
    if (i >= 0) ci.input({ ask: `scene:${node.id}:${i}` });
    go(s);
  };
}
/** Puts the officer inside at once: walls would stop him on the way in. */
const inside = (x, z) => `;Object.assign(window.__ci.world().officer.pos,{x:${x},z:${z}})`;
const stand = (o) => `(${officer})(${JSON.stringify(o)})`;

/** The pieces of each film, cut together: film.mjs's own options, and `y`, how far down the picture the strip sits (0 to 1). */
const CARDS = {
  'real-eighty-dollar-ticket': [
    { js: stand({ left: 1.15, ahead: 0.5, picks: 'first' }), from: 115.6, for: 2.2, y: 0.4 },
    { js: stand({ left: 1.15, ahead: 0.5, picks: 'first' }), from: 183.4, for: 3.8, y: 0.25 },
  ],
  'real-ten-dollars-of-regular': [
    { js: stand({ gap: 2.2, picks: ['turn', 'cab', 'hands'] }), from: 22.5, for: 2.5 },
    { js: stand({ gap: 2.2, picks: ['turn', 'cab', 'hands'] }), from: 88.5, for: 3, y: 0.2 },
  ],
  'real-raccoon-flood': [
    { js: stand({ gap: 2.4 }), from: 56.6, for: 2.6 },
    // The yard turns on you: skips the talk, and stops when one reaches the lens.
    {
      js: stand({ gap: 3, look: { x: 0, z: -33 } }),
      at: "2:w.mission.flags.push('flood')",
      from: 7.4,
      for: 2.6,
      y: 0.7,
    },
  ],
  'real-drone-shoplifters': [
    { from: 8, for: 2.8 },
    { from: 14, for: 3.2 },
  ],
  'real-professional-courtesy': [
    { time: 'night', js: stand({ left: 1.15, ahead: 0.75, picks: ['itsOn'] }), from: 26, for: 2.4, y: 0.6 },
    { time: 'night', js: stand({ left: 1.15, ahead: 0.75, picks: ['itsOn'] }), from: 30.8, for: 2.8, y: 0.6 },
  ],
  'real-in-use': [
    {
      time: 'night',
      js: stand({ picks: 'first', pitch: -0.25 }) + inside(6.5, 2.9),
      from: 28,
      for: 2.6,
      y: 0.35,
    },
    // Skips to his run for the kitchen door; stops while he is still in the air.
    {
      time: 'night',
      js: stand({ look: { x: 5.9, z: 6.9 }, pitch: -0.2 }) + inside(6.9, 3.4),
      at: "20:Object.assign(w.officer.pos,{x:6.9,z:4.9});Object.assign(w.driver.pos,{x:3.75,z:4.3});Object.assign(w.scene,{node:'bolt',step:0,forkAt:-1,at:w.t})",
      from: 21.5,
      for: 1.3,
      y: 0.3,
    },
  ],
  // The serious one: one quiet moment, no cuts, nothing of how it ends.
  'real-third-time-today': [{ js: stand({ gap: 1.6, pitch: -0.45 }), from: 15.5, for: 4.6, y: 0.75 }],
};

const args = process.argv.slice(2);
const draft = args.includes('--draft');
const recut = args.includes('--cut');
const only = args.filter((a) => !a.startsWith('--'));
const out = 'film-out/cards';
const calls = 'packages/client/public/menu/calls';
/** The strip on the card is 5 to 2; taking it a little in from the sides leaves the lens's dark corners out. */
const [W, H] = [1140, 456];
for (const id of only) if (!CARDS[id]) throw new Error(`${id} has no line in CARDS`);
for (const [id, cuts] of Object.entries(CARDS)) {
  if (only.length && !only.includes(id)) continue;
  const parts = cuts.map(({ y = 0.5, ...c }, i) => {
    const name = `${id}-${i}`;
    const say = { bot: 'none', mode: 'asHappened', time: 'day', ...c, fps: draft ? 5 : 30, name, out };
    const flags = Object.entries(say).flatMap(([k, v]) => [`--${k}`, String(v)]);
    const got = recut
      ? {}
      : spawnSync('node', ['tools/film/film.mjs', id, '--clean', ...flags], { stdio: 'inherit' });
    if (got.status) throw new Error(`${name} did not film`);
    return { file: `${out}/${name}.mp4`, crop: `crop=${W}:${H}:(iw-${W})/2:(ih-${H})*${y},scale=640:256` };
  });
  const to = draft ? out : calls;
  const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
  const graph =
    parts.map((p, i) => `[${i}:v]${p.crop}[v${i}];`).join('') +
    `${parts.map((_, i) => `[v${i}]`).join('')}concat=n=${parts.length}:v=1:a=0`;
  ff(...parts.flatMap((p) => ['-i', p.file]), '-filter_complex', graph, '-an', '-c:v', 'libvpx-vp9', '-crf', '36', '-b:v', '0', '-row-mt', '1', '-pix_fmt', 'yuv420p', `${to}/${id}.webm`); // prettier-ignore
  ff('-i', `${to}/${id}.webm`, '-frames:v', '1', '-quality', '80', `${to}/${id}.webp`);
  console.log(`${to}/${id}.webm`);
}
