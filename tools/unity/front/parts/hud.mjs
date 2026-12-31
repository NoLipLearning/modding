/** The display of a call, tied together: hud/hud.ts, with prompt.ts, fit.ts, objectives.ts, tutorial.ts, notebook.ts and shift.ts. */
import { dice, old } from '../old.mjs';
import { calls, near, sheet, shifts } from '../hud.mjs';

// What other files draw into this one: both games put down the same marks for it, with what it was handed.
const elsewhere = {
  wheel: ['drawWheel', 'drawWheelTip'],
  quick: ['drawQuick'],
  gear: ['drawGear', 'drawGearTip'],
  hints: ['drawHint'],
  swarmHud: ['drawSwarmHud'],
};
const swap = Object.fromEntries(
  Object.entries(elsewhere).map(([f, names]) => [
    `client/src/hud/${f}.ts`,
    names.map((n) => [`export function ${n}(`, `export const ${n} = (...a: any[]) => (globalThis as any).elsewhere.${n}(...a);\nfunction old_${n}(`]),
  ]),
); // prettier-ignore

const WORDS = 'Unit twelve, forty-one Orchard Lane, the caller says he has locked himself in. Threatened his sister! She is out front, and Supercalifragilistic-expialidocious-McAllister is waiting: "hurry" now… really? Yes'.split(' '); // prettier-ignore

export async function ask() {
  const o = await old({
    swap,
    files: {
      sim: 'sim/src/index.ts', content: 'client/src/content.ts', scale: 'client/src/hud/scale.ts', hud: 'client/src/hud/hud.ts', draw: 'client/src/hud/draw.ts',
      goals: 'client/src/hud/objectives.ts', tut: 'client/src/hud/tutorial.ts', shift: 'client/src/hud/shift.ts', prompt: 'client/src/hud/prompt.ts', keys: 'client/src/keys.ts',
      rank: 'client/src/cosmetics.ts', facts: 'unity/bridge/front/hud.ts', fpvFacts: 'unity/bridge/front/fpvHud.ts',
    },
  }); // prettier-ignore
  const { sim, content, scale, hud, draw } = o;
  const d = dice(23);
  const on = sheet(o.canvas);
  const [steps, seen] = [[], []];
  const add = (how, tell, want) => (steps.push(JSON.stringify([how, ...tell])), seen.push(want));
  const between = (a, b) => a + d.next() * (b - a);
  const maybe = (n, v) => (d.int(n) ? undefined : v());
  const some = (n) => Array.from({ length: n }, () => d.pick(WORDS)).join(' ');

  const { fs } = scale;
  const mark = (ctx, s, x, y, size) => draw.txt(ctx, s, x, y, size, '#abcdef', 'center');
  globalThis.elsewhere = {
    drawSwarmHud: (ctx) => mark(ctx, 'SWARM', 640, 60, 20),
    drawWheel: (ctx) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(640, 360, fs(240), 0, 6);
      ctx.fill();
      for (let i = 0; i < 6; i++) mark(ctx, `Slice ${i} of it`, 640 + fs(160) * [1, 0.5, -0.5, -1, -0.5, 0.5][i], 360 + fs(160) * [0, 0.87, 0.87, 0, -0.87, -0.87][i], 18); // prettier-ignore
      ctx.restore();
    },
    drawWheelTip: (ctx, _w, _q, key, top) => draw.wheelTip(ctx, `${key} and let go`, fs(240), top),
    drawGear: (ctx, _w, _g, key) => mark(ctx, `Gear ${key}`, 640, 360, 20),
    drawGearTip: (ctx, key, top) => draw.wheelTip(ctx, `${key} and pick`, fs(200), top),
    drawHint: (ctx, _h, y) => mark(ctx, 'A hint', 640, y, 17),
    drawQuick: (ctx, _w, _q, bottom, key, up, faces = [], left = false) => {
      for (let i = 0; i < 3; i++) mark(ctx, `${key} ${i} ${up} ${faces.length} ${!!left}`, left ? 800 : 700, bottom - fs(24) * i, 16);
    },
  }; // prettier-ignore

  // ---- What else is up, by chance ----
  const box = () => { const [x, y] = [between(0, 1100), between(0, 600)]; return { x0: x, y0: y, x1: x + between(20, 200), y1: y + between(20, 200) }; }; // prettier-ignore
  const MINE = {
    ...o.keys.DEFAULT_KEYS,
    use: 'KeyP',
    talk: 'Backquote',
    codeFour: 'F9',
    forward: 'ArrowUp',
    kick: 'Mouse4',
    answer: 'NumpadEnter',
  };
  const captions = (t) =>
    Array.from({ length: d.pick([0, 0, 1, 1, 2, 3]) }, () => ({ who: d.pick(['DRIVER', 'DISPATCH', 'YOU', 'NOTICE', 'SGT. DOZER']), text: some(d.pick([1, 5, 14, 30])), until: t + between(-0.5, 6) })); // prettier-ignore
  const mic = () => ({
    problem: d.pick([undefined, undefined, undefined, undefined, 'denied', 'none', 'unsupported']), loading: maybe(6, () => d.int(100)),
    thinking: !d.int(4), holding: !d.int(2), level: between(0, 1.4), text: d.pick(['', some(3), some(20)]), what: !d.int(5), quiet: !d.int(6), reported: !d.int(3),
    menu: d.int(3) ? null : { labels: ['Step out of the car', 'Hands!', 'Never mind'], sel: d.int(3) }, chip: d.int(3) ? null : 'Step out',
  }); // prettier-ignore
  const about = (t) => {
    const open = d.int(8);
    return {
      hits: maybe(3, () => [{ x: between(-9, 9), z: between(-9, 9), age: between(0, 1.6) }]), captions: captions(t), showHelp: !d.int(4), showNotes: !d.int(3), paused: !d.int(9),
      cueHints: !!d.int(3), wheel: d.int(6) ? { open: !open, gear: { open: open === 1 }, quick: {} } : undefined,
      camOff: maybe(12, () => ({ black: !d.int(4), glitch: !d.int(4), rec: !!d.int(2) })), dark: !d.int(30), flyIn: !d.int(30), swarm: maybe(9, () => ({})),
      lens: maybe(2, () => ({ fov: between(40, 100), fx: d.next() })), watching: maybe(7, () => d.pick(['Unit 2', 'Officer Featherstonehaugh'])),
      captionPx: d.pick([undefined, 18, 22, 27.5, 33]), keys: d.pick([undefined, o.keys.DEFAULT_KEYS, MINE]), hint: maybe(4, () => ({})), outline: maybe(4, box),
      faces: maybe(2, () => [box(), box()]), voice: maybe(6, () => ({ listening: !!d.int(2), blocked: !d.int(4), heard: maybe(2, () => ({ text: some(d.pick([2, 18])), ok: !!d.int(2) })) })),
      mic: maybe(4, mic), waypoint: maybe(3, () => ({ wp: { pos: { x: 1, z: 2 }, label: d.pick(['SCENE', some(4)]) }, spot: { x: between(60, 1200), y: between(60, 600), edge: !d.int(2) }, side: d.pick([-1, 1]), dist: between(0, 1500) })),
    };
  }; // prettier-ignore
  const told = (s) => ({
    ...s, wheel: !!s.wheel, wheelOpen: !!s.wheel?.open, gearOpen: !!s.wheel?.gear.open, swarm: !!s.swarm, hint: !!s.hint, shift: undefined,
    fpv: s.fpv && { ...s.fpv, f: o.fpvFacts.fpvFacts(s.fpv.f) },
  }); // prettier-ignore

  let drawn = new Set();
  let chance = 0;
  const { random } = Math;
  const show = (w, shift, more = {}) => {
    const s = { ...about(w.t), ...more, ...(shift ? { shift } : {}) };
    const size = d.pick([1, 1, 1.25, 1.5]);
    const rank = d.pick([0, 0, 1, 2, 4, 9]);
    o.rank.setRankNow(rank);
    scale.setTextScale(size);
    const facts = o.facts.hudFacts(w, { shift, cues: s.cueHints });
    // The same noise in both games, begun again for every picture.
    chance = 1;
    Math.random = () => (chance = (chance * 16807) % 2147483647) / 2147483647;
    const all = on((ctx) => hud.drawPlayHud(ctx, w, s));
    Math.random = random;
    for (const x of all) if (x[0] === 'fillText') drawn.add(x[1]);
    add('hud', [facts, told(s), size, rank], { all, left: scale.textScale() });
  };

  // ---- An officer in every sort of trouble, in real calls: moments close together, so that what shrank stays small a while ----
  const GUNS = ['beanbag', 'shotgun', 'rifle'];
  const trouble = (w, shift, times) => {
    const [me, m, t] = [w.officer, w.mission, w.t];
    const was = { ...me };
    const them = w.driver;
    const hurt = { wounded: them.wounded, state: them.state, bleed: them.bleed, bleedClock: them.bleedClock, hp: them.hp, aided: them.aided }; // prettier-ignore
    const then = { ...m, objectives: [...m.objectives], flags: [...m.flags] };
    const facts = w.driver.story?.facts;
    const said = facts?.map((f) => ({ ...f }));
    const met = w.driver.personality?.greeted;
    const people = [...sim.allSuspects(w), ...w.civilians].map((p) => p.pos);
    const police = w.cars.filter((c) => c.police);
    const guns = police.map((c) => c.guns);
    const trunks = police.map((c) => sim.carPoint(c, sim.TRUNK));
    for (let i = 0; i < times; i++) {
      w.t += d.pick([0.1, 0.4, 0.9, 2]);
      if (i) {
        Object.assign(me, was, {
          hp: d.pick([100, 60]), alive: !!d.int(12), deathT: between(0, 5), weapon: d.int(5), ammo: d.int(18), mags: d.int(4), taser: d.int(2), taserSpares: d.int(3), pepper: d.int(4),
          longGun: maybe(2, () => ({ id: d.pick(GUNS), mag: d.int(6), spare: d.int(9), loadAt: maybe(3, () => w.t) })), reloadUntil: w.t + d.pick([-1, -1, 1]), cuffProg: d.pick([0, 0, 0, d.next()]),
          wound: maybe(3, () => ({ ...was.wound, hits: [], bleed: d.pick([0, 0.3, 1.4]), bandage: d.pick([0, between(0, 5)]) })), refused: maybe(5, () => ({ t: w.t - between(0, 4), why: 'Both hands are full: sling it first (1, 2 or 3)' })),
          down: maybe(9, () => ({ at: w.t, until: w.t + between(-1, 40), prog: d.pick([0, 0, d.next() * 1.2]), heldAt: 0, tased: !d.int(3), winded: !d.int(4) })),
          name: d.pick([was.name, 'Featherstonehaugh', undefined]), seated: d.int(4) ? was.seated : undefined,
        });
        if (people.length && d.int(3)) {
          const [at, turn, far] = [d.pick(people), between(-3, 3), between(0.8, 3)];
          me.pos = { ...me.pos, x: at.x + Math.sin(turn) * far, z: at.z + Math.cos(turn) * far };
          me.yaw = turn;
        }
        if (trunks.length && d.int(3)) me.pos = { ...me.pos, ...d.pick(trunks) };
        m.objectives = m.objectives.map((x) => (d.int(5) ? x : d.pick(['active', 'done', 'failed'])));
        for (const x of w.incident.objectives ?? []) if (x.now && !d.int(3)) m.flags.push(x.now);
        m.refused = maybe(5, () => ({ t: w.t - between(0, 4), why: 'Not yet: somebody still needs an ambulance' }));
        m.ended = then.ended || !d.int(8);
        m.nudge = { ...then.nudge, level: d.int(4) };
        for (const c of police) c.guns = maybe(3, () => GUNS.filter((id) => (id === 'beanbag' ? !d.int(4) : d.int(2))).map((id) => ({ id, mag: 1, spare: 1 })));
        Object.assign(them, hurt, !d.int(3) && { wounded: true, state: 'down', bleed: d.pick([0, 1, 2.5]), bleedClock: d.next(), hp: 30, aided: false });
        for (const f of facts ?? []) {
          f.said = !!d.int(2);
          f.caught = !d.int(4);
          f.ev = Array.from({ length: d.int(3) }, () => ({ src: d.pick(['license', 'plate', 'search', 'near', 'witness', 'dispatch', 'tests']), text: some(d.pick([2, 9])) }));
        }
        if (w.driver.personality) w.driver.personality.greeted = !!d.int(2);
      } // prettier-ignore
      show(w, shift);
    }
    for (const k of Object.keys(me)) if (!(k in was)) delete me[k];
    Object.assign(me, was);
    Object.assign(m, then);
    Object.assign(them, hurt);
    police.forEach((c, i) => (c.guns = guns[i]));
    for (const [i, f] of (facts ?? []).entries()) Object.assign(f, said[i]);
    if (w.driver.personality) w.driver.personality.greeted = met;
    w.t = t;
  };
  const CALLS = [
    'traffic-stop',
    'domestic-3b',
    'bar-fight',
    'gas-station-armed',
    'park-streaker',
    'motel-noise',
  ];
  for (const w of calls(sim, content, CALLS, { seconds: 15, every: 3.7, officers: 2 })) {
    trouble(w, null, 9);
    // The partner's own display.
    if (w.officers[1]) sim.viewAs(w, 1, () => show(w, null));
  }

  // ---- Shifts: offers, the way there, the terminal, and the end ----
  const mods = sim.MODIFIERS.map((x) => x.id);
  const on2 = (s) => {
    const w = sim.shiftWorld(s);
    show(w, s);
    const [opts, home, bye, seated] = [s.opts, s.home, s.bye, w.officer.seated];
    s.opts = {
      ...opts,
      freeRoam: !d.int(3),
      mods: d.int(2) ? [] : [d.pick(mods), d.pick(mods)],
      tutorial: maybe(4, () => ({})),
    };
    s.home = d.int(3) ? home : true;
    s.bye = maybe(3, () => ({ at: s.t - between(0, 7) }));
    if (!d.int(3)) w.officer.seated = seated ? undefined : { car: 0, seat: 0 };
    show(w, s, { paused: false, camOff: undefined, dark: false, flyIn: false });
    Object.assign(s, { opts, home, bye });
    w.officer.seated = seated;
  };
  const SHIFTS = [
    { seed: 3, spike: 'always', length: 900, driverMode: 'random', seconds: 48 },
    {
      seed: 11,
      early: true,
      driverMode: 'random',
      twists: 'random',
      names: ['Unit 12', 'Unit 2'],
      seconds: 54,
    },
  ];
  let scene;
  for (const s of shifts(sim, content, SHIFTS, { every: 1.5 })) {
    on2(s);
    if (s.call && !d.int(2)) trouble(s.call, s, 6);
    if (s.call?.cars.some((c) => c.police)) scene = s.call;
  }
  // ---- At the trunk, with every gun there or not, by every rank ----
  const boot = scene.cars.find((c) => c.police);
  Object.assign(scene.officer, {
    pos: { ...scene.officer.pos, ...sim.carPoint(boot, sim.TRUNK) },
    seated: undefined,
    alive: true,
  });
  for (let i = 0; i < 60; i++) {
    const gun = (id) => ({ id, mag: 1, spare: 1 });
    boot.guns = GUNS.filter(() => d.int(2)).map(gun);
    scene.officer.longGun = maybe(2, () => gun(d.pick(GUNS)));
    show(scene, null, { camOff: undefined, dark: false, flyIn: false, wheel: undefined });
  }
  const lesson = content.incidentById('ride-along');
  for (const s of shifts(sim, content, [{ seed: 2, tutorial: lesson, seconds: 8 }], { every: 2 })) on2(s);
  const inc = content.ALL_REAL.find((x) => x.fpv);
  const drone = sim.createWorld(content.levelById(inc.level), inc, { seed: 3, driverMode: 'asHappened' });
  for (let n = 0; n < 240; n++) {
    sim.stepAll(drone, [{ ...sim.emptyInput(drone), fire: n > 50 && n % 2 === 0 }]);
    const f = drone.frames.at(-1)?.fpv;
    if (!f || n % 10) continue;
    const marks = [{ name: 'ONE', bag: 3, dist: 12.4, x: 300, y: 200 }];
    show(drone, null, {
      fpv: { f, since: n / 30, marks, mates: [{ name: 'Unit 2', x: 700, y: 300 }] },
      camOff: undefined,
    });
  }

  // ---- The ride-along's steps, and the small ones on their own ----
  const l = sim.createWorld(content.levelById(lesson.level), lesson, {
    seed: 1,
    driverMode: 'random',
    equipment: content.EQUIPMENT,
  });
  for (let i = 0; i < 60; i++) {
    l.mission.tut =
      maybe(9, () => 0) === 0
        ? undefined
        : { step: i % (lesson.tutorial.length + 1), at: 0, x: 0, z: 0, yaw: 0 };
    l.t = i * 0.7;
    show(l, null, { camOff: undefined, dark: false, flyIn: false });
  }
  for (let i = 0; i < 200; i++) {
    scale.setTextScale(d.pick([1, 1.25, 1.5]));
    const line = Array.from({ length: d.int(4) }, () => `${d.pick(['F', 'G', 'V', 'Mouse4', 'WayTooLongKey', ''])}${d.pick(['  ', ' ', ' to '])}${some(1 + d.int(4))}`).join(d.pick(['     ', '   ']));
    const k = d.pick([o.keys.DEFAULT_KEYS, MINE]);
    const [cx, cy, size, align, pulse, ring, color] = [between(0, 1280), between(0, 720), d.pick([12, 16, 19, 24]), d.pick(['left', 'center']), maybe(2, d.next), maybe(2, () => between(-0.2, 1.2)), maybe(3, () => '#ffb3a6')];
    let wide = 0;
    const all = on((ctx) => (wide = o.prompt.drawPrompt(ctx, o.prompt.parsePrompt(line), cx, cy, { size, align, pulse, ring, color })));
    const words = `{talk} then {move}, {nothing} {${d.pick(Object.keys(k))}} ${line}`;
    const long = some(1 + d.int(12));
    add('small', [line, k, [cx, cy, size], align, pulse ?? null, ring ?? null, color ?? null, scale.textScale(), words, long], {
      wide, all, with: hud.withKeys(line, k), fill: o.tut.fillKeys(words, k), mdt: o.shift.mdtLines(long), help: hud.helpLines(k, !(i % 2)),
    });
  } // prettier-ignore

  // Everything was there at least once.
  const every = [...drawn].join('\n');
  for (const x of ['Answer the call', 'Sign off', 'Press again', 'MDT  ', 'BACK TO THE STATION', 'km ', 'TWICE TO SIGN OFF', 'LEFT', 'OFFICER DOWN', "YOU'RE DOWN", 'Back on your feet', 'seconds to reach', 'getting you up', 'BANDAGING', 'WATCHING', 'INJURED',
    'PISTOL', 'TASER', 'PEPPER', 'BEANBAG', 'HOLSTERED', 'Take the', 'Swap for', 'back', 'Long guns locked', 'Render aid', 'bandage yourself', 'scene clear', 'Objective complete', 'Objective failed', '(optional)', 'Not yet', 'Both hands',
    "doesn't add up", '✓ caught', "✗ doesn't match", 'Vibe', 'Says: ', 'Sobriety test: ', 'RIDE-ALONG', 'Hold Backspace', 'YOU NEED THESE', 'LATER', 'Did you mean', 'Thanks, noted', 'Too quiet', 'MIC BLOCKED', 'NO MIC', 'MIC ●', 'not an order', 'Slice', 'Gear', 'A hint', 'SWARM', 'T 0 ', 'NO VIDEO'])
    if (!every.includes(x)) throw new Error(`nothing drawn says ${x}`); // prettier-ignore
  return { text: `[${steps.join(',')}]`, check: near(seen) };
}
