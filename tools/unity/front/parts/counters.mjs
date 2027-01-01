/** What is counted on the big calls: hordeHud.ts, raccoonHud.ts, hud/swarmHud.ts. */
/* global localStorage, location, structuredClone */
import { camera, near, sheet } from '../hud.mjs';
import { dice, old, told } from '../old.mjs';
import { call, RULES } from '../worlds.mjs';

export async function ask() {
  const bridge = (n) => `unity/bridge/front/${n}.ts`;
  const o = await old({
    page: true,
    files: {
      ...RULES, horde: 'client/src/hordeHud.ts', raccoon: 'client/src/raccoonHud.ts', swarm: 'client/src/hud/swarmHud.ts',
      hordeF: bridge('hordeHud'), raccoonF: bridge('raccoonHud'), swarmF: bridge('swarmHud'),
    },
  }); // prettier-ignore
  const { sim, content, dom, canvas } = o;
  const d = dice(53);
  const between = (a, b) => a + d.next() * (b - a);
  const some = (x) => (typeof x === 'number' ? x : null);
  const on = sheet(canvas);
  const [steps, seen] = [[], []];
  const came = new Set();
  // Told as it is now: the world goes on.
  const add = (how, tell, want) => (
    steps.push(JSON.stringify([how, ...tell])),
    seen.push(JSON.parse(JSON.stringify(want)))
  );
  const newest = () => dom.body.childNodes.at(-1);

  // ---- The horde: alone and with others, runs that end and begin, saves of every kind ----
  const SAVES = [
    null,
    '',
    '{"wave":3,"downed":20}',
    '{"wave":1,"downed":2}',
    '{"wave":2}',
    '{}',
    '[]',
    '{"wave":',
    'soap',
    '7',
  ];
  const NAMES = [undefined, 'Unit 12', 'Dale', 'Unit 2'];
  for (let n = 0; n < 6; n++) {
    location.search = n % 2 ? '?hordeStats=1' : '';
    const memory = n % 4 === 1 ? { geometries: 1234, textures: 77 } : null;
    const hud = o.horde.createHordeHud(() => memory);
    const el = newest();
    add('horde', [n % 2 === 1, memory], told(el, canvas.ORDERS));
    for (let run = 0; run < 3; run++) {
      const save = SAVES[(n * 3 + run) % SAVES.length];
      localStorage.clear();
      if (save !== null) localStorage.setItem('ci.hordeBest', save);
      const kept = () => [localStorage.getItem('ci.hordeBest'), localStorage.getItem('ci.hordeFound'), o.horde.hordeFound(), some(o.horde.hordeBest().wave), some(o.horde.hordeBest().downed)]; // prettier-ignore
      add('save', [save], kept());
      const play = call({ sim, content }, 'horde', n * 3 + run + 1);
      const w = play.world();
      for (let k = d.int(4); k > 0; k--) sim.addOfficer(w, d.pick(NAMES));
      const crew = w.officers.length;
      let now = between(0, 50);
      for (let p = 0; p < 20; p++) {
        for (let k = d.int(7); k > 0; k--) play.step();
        now += d.pick([0.016, 0.3, 1.4, 3.1]);
        const h = w.horde;
        // More happens than in the first minute of a real run.
        if (!d.int(5)) h.wave += d.int(3);
        if (!d.int(3)) {
          h.downed += d.int(9);
          h.downedBy = d.int(6)
            ? w.officers.slice(0, d.pick([crew, crew, 1])).map(() => d.int(5))
            : undefined;
        }
        if (!d.int(5))
          for (let k = d.int(3); k > 0; k--)
            w.events.push({ t: w.t, type: 'hordeWave', wave: h.wave, cleared: !!d.int(2) });
        for (const c of w.civilians) if (!d.int(9) && c.fighter) c.state = d.pick(['down', 'gone', c.state]);
        const none = !d.int(12);
        const me = d.int(crew);
        const facts = o.hordeF.hordeFacts(none ? null : w);
        hud.update(none ? null : w, now, me);
        add('update', [facts ?? null, now, me], [told(el, canvas.ORDERS), ...kept()]);
        const tally = o.horde.coopTally(w, me);
        add('tally', [o.hordeF.hordeFacts(w), me], tally);
        for (const x of ['A tie', 'Month: you', 'Their union']) if (tally.includes(x)) came.add(x);
        if (el.textContent.includes('Hydrate')) came.add('cleared');
      }
      if (d.int(5)) {
        const me = d.int(crew);
        // As good as the best one, or better by one.
        if (!d.int(3)) {
          const even = JSON.stringify({ wave: w.horde.wave, downed: w.horde.downed - d.int(2) });
          localStorage.setItem('ci.hordeBest', even);
          add('save', [even], [even, null, true, w.horde.wave, JSON.parse(even).downed]);
          localStorage.removeItem('ci.hordeFound');
        }
        const facts = o.hordeF.hordeFacts(w);
        const says = hud.finish(w, me);
        add('finish', [facts, me], [says, told(el, canvas.ORDERS), ...kept()]);
        came.add(says.includes('New personal best') ? 'best' : 'not the best');
      }
    }
  }

  // ---- The raccoons ----
  {
    const hud = o.raccoon.createRaccoonHud();
    const el = newest();
    add('raccoon', [], told(el, canvas.ORDERS));
    const play = call({ sim, content }, 'real-raccoon-flood', 2);
    for (let p = 0; p < 90; p++) {
      play.step();
      const w = play.world();
      const k = w.critters;
      if (d.int(3))
        Object.assign(k, {
          flood: !!d.int(4),
          cleared: !d.int(8),
          killed: Math.max(0, k.total - d.pick([0, 1, 1, 2, 17])),
        });
      const there = d.int(9) ? w : null;
      const left = o.raccoonF.raccoonFacts(there);
      hud.update(there);
      add('left', [left], told(el, canvas.ORDERS));
      came.add(`raccoons ${Math.min(2, left)}`);
    }
  }

  // ---- The drones: every wave, looked at from everywhere, and what does not come in a run ----
  const play = call({ sim, content }, 'data-center', 4);
  const w = play.world();
  Object.assign(w.swarm, { phase: 'talk', at: -99 });
  for (let p = 0; p < 330; p++) {
    for (let k = p ? d.int(9) : 9; k > 0; k--) play.step();
    const k = w.swarm;
    // Nobody waits for the end of a wave here.
    if (k.phase === 'wave' && w.t - k.at > 11) Object.assign(k, { left: 0, list: [] });
    if (k.phase === 'break' && w.t - k.at > 4) k.at = -99;
    const was = w.frames.at(-1);
    const f = { ...was, swarm: structuredClone(was.swarm) };
    const s = f.swarm;
    if (!d.int(4)) {
      f.t += between(0, 1);
      Object.assign(s, { hp: d.pick([100, 61, 60, 31, 30, 4]), n: d.int(5), left: d.int(40), at: f.t - between(0, 7), phase: d.pick(['open', 'talk', 'wave', 'wave', 'wave', 'break', 'done', 'down']) }); // prettier-ignore
      for (let i = 0; i < s.list.length; i += sim.SWARM_STRIDE) if (d.int(2)) [s.list[i + 1], s.list[i + 8]] = [d.int(4), d.int(8)]; // prettier-ignore
    }
    const me = sim.eyeOf(w.officer);
    const eye = d.int(2) ? me : { x: between(-40, 40), y: between(1, 30), z: between(-40, 40) };
    // Mostly turned to where they come from.
    const it = s.list.length ? d.int(s.list.length / sim.SWARM_STRIDE) * sim.SWARM_STRIDE : null;
    const [dx, dy, dz] =
      it === null ? [0, 0, 1] : [2, 3, 4].map((i, n) => s.list[it + i] - [eye.x, eye.y, eye.z][n]);
    const yaw = Math.atan2(-dx, -dz) + between(-0.4, 0.4) + (d.int(4) ? 0 : 3);
    const cam = [
      eye.x,
      eye.y,
      eye.z,
      yaw,
      Math.atan2(dy, Math.hypot(dx, dz)) + between(-0.2, 0.2),
      between(300, 700),
    ];
    const fx = d.pick([0, 1, d.next()]);
    const hud = o.swarm.swarmHud(w, f, { position: eye }, yaw, camera(cam), fx);
    add('swarm', [o.swarmF.swarmFacts(w, f, eye) ?? null, cam, fx], hud ? { marks: hud.marks, all: on((c) => o.swarm.drawSwarmHud(c, hud)) } : null); // prettier-ignore
    if (!hud) continue;
    came.add(`${hud.phase} ${Math.min(2, hud.n)}`);
    for (const m of hud.marks)
      came.add(`${m.hot ? 'hot' : 'calm'} ${m.edge === undefined ? 'in' : 'out of'} the picture`);
    if (hud.marks.some((m) => m.kind === 3 && m.edge === undefined)) came.add('a package');
  }
  for (const x of [
    'A tie',
    'Month: you',
    'Their union',
    'cleared',
    'best',
    'not the best',
    'raccoons 0',
    'raccoons 1',
    'raccoons 2',
    'wave 1',
    'wave 2',
    'break 1',
    'break 2',
    'done 2',
    'hot in the picture',
    'hot out of the picture',
    'calm in the picture',
    'calm out of the picture',
    'a package',
  ])
    // prettier-ignore
    if (!came.has(x)) throw new Error(`never came to "${x}"; it did to ${[...came].sort().join(', ')}`);
  return { text: `[${steps.join(',')}]`, check: near(seen) };
}
