/** The key hints: hud/hints.ts, on real calls and a shift, with everything they look at turned this way and that. */
import { near, sheet } from '../hud.mjs';
import { dice, old } from '../old.mjs';
import { call, RULES, table } from '../worlds.mjs';

const CALLS = [
  'traffic-stop',
  'shift',
  'shift',
  'gas-station-armed',
  'real-eighty-dollar-ticket',
  'domestic-3b',
];
const IDS = [
  'ammo',
  'repair',
  'talk',
  'light',
  'reload',
  'notes',
  'lights',
  'crouch',
  'sprint',
  'search',
  'codeFour',
  'trunk',
];

export async function ask() {
  const o = await old({
    files: { ...RULES, hints: 'client/src/hud/hints.ts', keys: 'client/src/keys.ts', scale: 'client/src/hud/scale.ts', hintsF: 'unity/bridge/front/hints.ts' },
  }); // prettier-ignore
  const { sim, content, hints, keys } = o;
  const d = dice(61);
  const on = sheet(o.canvas);
  const facts = table();
  const [series, seen] = [[], []];
  const came = new Set();
  for (let n = 0; n < 8; n++) {
    const plays = CALLS.map((kind, i) => call({ sim, content }, kind, n * 7 + i + 1));
    let mine = {};
    for (let k = d.int(6); k > 0; k--)
      mine = keys.rebind(
        mine,
        d.pick(keys.ACTIONS)[0],
        d.pick(['KeyI', 'CapsLock', 'AltLeft', 'Digit9', 'ShiftRight', 'KeyP']),
      );
    const map = keys.resolveKeys(mine);
    const uses = Object.fromEntries(IDS.map((id) => [id, d.pick([0, 0, 0, 1, 2])]));
    const start = { ...uses };
    let enabled = true;
    const mind = hints.createHints({
      enabled: () => enabled,
      uses: (id) => uses[id],
      use: (id) => void uses[id]++,
    });
    const [steps, all] = [[], []];
    let [play, busy, notes, dt, size] = [plays[n % plays.length], false, false, 0.1, 1];
    let twist = () => {};
    for (let p = 0; p < 600; p++) {
      if (!d.int(70)) play = d.pick(plays);
      if (!d.int(9)) play.step();
      const w = play.world();
      const me = w.officer;
      if (!d.int(20)) twist = turned(sim, w, d);
      if (!d.int(16)) w.events.push(d.pick([
        { t: w.t, type: d.int(3) ? 'reload' : 'search', oi: d.int(2) }, { t: w.t, type: 'cmd', id: d.pick(['ammo', 'repair', 'stop']) }, { t: w.t, type: 'ask', id: 'license' }, { t: w.t, type: 'reload' },
        { t: w.t, type: 'end', reason: d.pick(['cleared', 'left']) }, { t: w.t, type: 'stripTaken' }, { t: w.t, type: 'note', text: 'x' }, { t: w.t, type: 'shot', by: d.pick(['driver', 'officer']), from: { ...me.pos }, to: { ...me.pos } },
      ])); // prettier-ignore
      if (!d.int(25)) busy = !busy && !d.int(2);
      if (!d.int(25)) notes = !notes;
      if (!d.int(60)) enabled = !enabled || !!d.int(3);
      if (!d.int(40)) for (const id of IDS) uses[id] = 0;
      const wiped = IDS.every((id) => !uses[id]);
      if (!d.int(30)) [dt, size] = [d.pick([0.016, 0.1, 0.3, 0.3, 0.9]), d.pick([1, 1.25, 1.5])];
      o.scale.setTextScale(size);
      // As it is posed for this one picture; the call itself goes on as it was.
      const back = twist(w);
      const f = facts.put(o.hintsF.hintsFacts(w));
      const h = mind.update(w, dt, { keys: map, notesOpen: notes, busy });
      const y = d.int(3) ? undefined : 300 + d.int(300);
      steps.push([f, dt, notes, busy, enabled, wiped, size, y ?? null]);
      all.push({ h, now: hints.hintsNow(w, notes), dark: hints.isDark(w), uses: { ...uses }, all: h && on((c) => (y === undefined ? hints.drawHint(c, h) : hints.drawHint(c, h, y))) }); // prettier-ignore
      if (h) came.add(h.id);
      back?.();
    }
    series.push({ keys: map, start, steps });
    seen.push(all);
  }
  for (const id of IDS)
    if (!came.has(id)) throw new Error(`no hint said "${id}", only ${[...came].join(', ')}`);
  return { text: JSON.stringify({ facts: facts.list, series }), check: near(seen) };
}

/** One way for a call to stand: `now(w)` puts it so and gives back what puts it right again. */
function turned(sim, w, d) {
  const patrol = !!w.opts.patrol;
  const [weapon, empty, state, far, pace] = [
    d.int(5),
    !!d.int(2),
    d.pick(['cuffed', 'cuffed', 'flee', 'flee', 'standing', 'down', null]),
    d.pick([1, 2.9, 3.1, 3.9, 4.1, 8, 13]),
    d.pick([0, 0, 4, 6]),
  ];
  const [crouch, fl, clock, seated, speed, lit] = [
    !!d.int(2),
    !!d.int(2),
    d.pick(['19:00:00', '18:59:59', '05:59:00', '06:00:00', '12:10:00', undefined]),
    d.pick([null, null, 0, 0, 1]),
    d.pick([0, 4, 4.1, 12]),
    !d.int(3),
  ];
  const [chase, strips, strip, worn, jobs, hp] = [
    d.pick([null, null, 'coming', 'chase', 'over']),
    !d.int(4),
    !d.int(4),
    !d.int(4),
    !d.int(4),
    d.pick([100, 100, 0]),
  ];
  const ended = !d.int(15);
  const age = d.pick([null, null, 2, 9, 21]);
  return (now) => {
    if (now !== w) return undefined;
    const undo = [];
    const put = (x, more) => {
      const was = Object.fromEntries(Object.keys(more).map((k) => [k, [k in x, x[k]]]));
      Object.assign(x, more);
      undo.push(() => { for (const [k, [had, v]] of Object.entries(was)) if (had) x[k] = v; else delete x[k]; }); // prettier-ignore
    };
    const me = w.officer;
    put(me, { weapon, crouch, fl, strip: strip || undefined, vel: { x: pace, y: 0, z: 0.5 } });
    put(me, empty ? { ammo: 0, mags: weapon === 1 ? 2 : 0, taser: 0, taserSpares: 1 } : {});
    put(w.incident, { clock });
    if (ended) put(w.mission, { ended: 'left' });
    if (age !== null) put(w, { t: age });
    if (patrol) {
      const car = w.cars.find((c) => c.kind !== 'civilian' && c.seats) ?? w.cars[0];
      for (const c of w.cars) put(c, { seats: c.seats.map((s) => (s === 0 ? -1 : s)) });
      if (seated !== null)
        put(car, { seats: car.seats.map((s, i) => (i === seated ? 0 : s)), speed, lights: lit });
      if (worn) put(car, { flats: 1 });
      put(w, {
        pursuit: chase ? { ...w.pursuit, phase: chase } : undefined,
        strips: strips ? [{}] : undefined,
      });
      if (w.fleet) put(w.fleet, { jobs: jobs ? [{}] : [] });
    } else {
      if (state) put(w.driver, { state });
      put(w.driver, {
        hp,
        pos: { x: me.pos.x - Math.sin(me.yaw) * far, y: 0, z: me.pos.z - Math.cos(me.yaw) * far },
      });
    }
    return () => { for (const f of undo.reverse()) f(); }; // prettier-ignore
  };
}
