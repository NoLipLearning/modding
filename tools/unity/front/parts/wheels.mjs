/** What the wheels and the lines under the crosshair look like on real calls: hud/wheel.ts, hud/gear.ts, hud/quick.ts. */
import { near, sheet } from '../hud.mjs';
import { dice, old } from '../old.mjs';
import { call, RULES, table, toTrunk } from '../worlds.mjs';

const CALLS = [
  'traffic-stop',
  'shift',
  'real-eighty-dollar-ticket',
  'bar-fight',
  'domestic-3b',
  'data-center',
  'horde',
];

export async function ask() {
  const bridge = (n) => `unity/bridge/front/${n}.ts`;
  const o = await old({
    files: {
      ...RULES, wheels: 'client/src/hud/wheel.ts', gears: 'client/src/hud/gear.ts', quicks: 'client/src/hud/quick.ts', scale: 'client/src/hud/scale.ts',
      wheelF: bridge('wheel'), quickF: bridge('quick'), gearF: bridge('gearWheel'),
    },
  }); // prettier-ignore
  const { sim, content, wheels, gears, quicks } = o;
  const d = dice(41);
  const between = (a, b) => a + d.next() * (b - a);
  const on = sheet(o.canvas);
  const facts = { wheel: table(), quick: table(), gear: table() };
  const [series, seen] = [[], []];
  const came = new Set();
  for (const [n, kind] of CALLS.entries()) {
    const play = call({ sim, content }, kind, kind.startsWith('real') ? 5 : n + 3);
    // Its first choice comes late.
    if (kind.startsWith('real')) for (let k = 0; k < 2020; k++) play.step();
    // The drones come at once.
    const drones = play.world()?.swarm;
    if (drones) Object.assign(drones, { phase: 'talk', at: -99 });
    const wheel = wheels.createWheel();
    const { quick, gear } = wheel;
    const [steps, all] = [[], []];
    for (let p = 0; p < 34; p++) {
      for (let k = d.int(14); k > 0; k--) play.step();
      const w = play.world();
      const me = w.officer;
      // What they hold changes little by itself.
      if (d.int(3)) Object.assign(me, { weapon: d.int(5), ammo: d.int(16), mags: d.int(4), taser: d.int(2), taserSpares: d.int(3), pepper: d.pick([0, 0.4, 1, 3]), fl: !!d.int(2), longGun: d.pick([undefined, { id: d.pick(['beanbag', 'shotgun', 'rifle']), mag: d.int(9), spare: d.int(20) }]) }); // prettier-ignore
      if (!d.int(4)) toTrunk(sim, w);
      const size = d.pick([1, 1, 1.25, 1.5, 0.85]);
      o.scale.setTextScale(size);
      const does = [];
      const act = (...a) => {
        does.push(a);
        const [what, x, y] = a;
        if (what === 'update') wheel.update(w, x);
        else if (what === 'select') wheel.select(w, x);
        else if (what === 'scroll') quick.scroll(x);
        else if (what === 'gear') {
          gear.show();
          gear.move(x, y);
        } else wheel[what](x, y);
      };
      const early = [facts.wheel.put(o.wheelF.wheelFacts(w)), facts.quick.put(o.quickF.quickFacts(w))];
      act('update', between(0, 1));
      if (d.int(4)) act('show');
      // Onto a page of the wheel, or not.
      if (d.int(2)) act('select', d.int(4));
      if (!wheel.open) act('show');
      if (d.int(5)) {
        act('move', between(-90, 90), between(-90, 90));
        act('update', d.pick([0.01, 0.1]));
      }
      for (let k = d.int(4); k > 0; k--) act('scroll', d.pick([-1, 1]));
      if (d.int(5)) act('gear', between(-90, 90), between(-90, 90));
      // The call may have gone on since the lines were chosen.
      const was = [...quick.lines];
      for (let k = d.int(4) ? 0 : 30; k > 0; k--) play.step();
      const w2 = play.world();
      const late = [
        facts.wheel.put(o.wheelF.wheelFacts(w2)),
        facts.quick.put(o.quickF.quickFacts(w2, was)),
        facts.gear.put(o.gearF.gearFacts(w2)),
      ];
      const [key, bottom, up, leftTaken] = [
        d.pick(['T', 'B', 'Caps Lock', 'Right Shift', 'Page Down']),
        between(330, 640),
        !!d.int(2),
        !!d.int(2),
      ];
      const faces = Array.from({ length: d.pick([0, 0, 1, 1, 2, 5]) }, () => { const [x, y] = [between(100, 1100), between(200, 520)]; return { x0: x, y0: y, x1: x + between(30, 330), y1: y + between(30, 330) }; }); // prettier-ignore
      steps.push({ now: early, does, late, size, key, bottom, up, leftTaken, faces });
      all.push({
        page: wheel.page, sel: quick.sel,
        wheel: on((c) => wheels.drawWheel(c, w2, wheel)), tip: on((c) => wheels.drawWheelTip(c, w2, wheel, key, bottom)),
        gear: on((c) => gears.drawGear(c, w2, gear, key)), gearTip: on((c) => gears.drawGearTip(c, key, bottom)),
        quick: on((c) => quicks.drawQuick(c, w2, quick, bottom, key, up, faces, leftTaken)), spot: quick.spot,
      }); // prettier-ignore
      came.add(`${w2.opts.patrol ? 'patrol ' : ''}${wheel.page}`);
      if (quick.spot) came.add('moved off a face');
      if (quick.lines.length > 1) came.add('a choice');
      const late2 = facts.quick.list[late[1]];
      if (late2.also.length) came.add('a line that went away');
      if (late2.scene) came.add('a scene');
      if (late2.swarm) came.add('drones');
      if (late2.lines.some((l) => l.fresh)) came.add('NEW');
      if (late2.lines.some((l) => l.loud)) came.add('louder');
    }
    series.push(steps);
    seen.push(all);
  }
  for (const x of [
    'top',
    'talk',
    'restrain',
    'radio',
    'patrol top',
    'moved off a face',
    'a choice',
    'a line that went away',
    'a scene',
    'drones',
    'NEW',
    'louder',
  ])
    if (!came.has(x)) throw new Error(`never came to "${x}"; it did to ${[...came].sort().join(', ')}`);
  return {
    text: JSON.stringify({
      facts: Object.fromEntries(Object.entries(facts).map(([k, t]) => [k, t.list])),
      series,
    }),
    check: near(seen),
  };
}
