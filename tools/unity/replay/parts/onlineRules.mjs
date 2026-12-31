// Online play on the C# rules themselves (Online/SimRules.cs): the old server steps real calls and shifts and sends what it always
// sends; the old player and the C# player get the same messages at the same moments. Every tick both copies of the world must add up
// to the same, and the C# one may not ask for a fresh copy more often than the old one did. Late joins, broken lines and players who
// come back are in it, so fresh copies out of a snapshot and officers who are away are too.
import { pinned, put } from '../kit.mjs';
import { dice, old, Player, root } from './online/old.mjs';
pinned('sim/src/net.ts', 'sim/src/snapshot.ts', 'sim/src/shiftSnapshot.ts', 'client/src/net/coop.ts');

const { createCoop, Lobby, loadContent, W, SS } = await old(
  'coopRules',
  `export * from 'packages/client/src/net/coop.ts';
   export { Lobby } from 'packages/server/src/room.ts';
   export { loadContent } from 'packages/server/src/content.ts';
   export * as W from 'packages/sim/src/world.ts';
   export * as SS from 'packages/sim/src/shiftSnapshot.ts';`,
);
const content = (globalThis.__content = loadContent(root + 'content'));
const KEYS = [
  'fire',
  'aim',
  'sprint',
  'interact',
  'crouchToggle',
  'reload',
  'flashlightToggle',
  'answer',
  'peek',
  'kick',
  'jump',
  'shove',
  'bandage',
  'siren',
  'firm',
  'aid',
  'clear',
  'carRadio',
];
const at = (o) => [o.pos.x, o.pos.y, o.pos.z];
let ticks = 0;
let sums = 0;

function player(random) {
  const p = new Player(random);
  const none = Object.fromEntries(
    ['onRoom', 'onStart', 'onStartShift', 'onShift', 'onWorld', 'onError', 'onClose'].map((k) => [
      k,
      () => {},
    ]),
  );
  let coop;
  const make = () => (coop = createCoop(none, () => 'ws://here/ws'));
  make();
  const run = (e) => {
    const sock = p.page.sockets[e.n];
    switch (e.do) {
      case 'host': return void coop.host(e.name, e.pick);
      case 'join': return void coop.join(e.code, e.name);
      case 'start': return void coop.start(e.pick);
      case 'input': return void coop.sendInput(e.input);
      case 'pump': return void coop.pump();
      case 'predicted': { const o = coop.predicted(); return o && at(o); }
      case 'ring': return void p.page.ring(e.now);
      case 'opened': sock.readyState = 1; return void sock.onopen();
      case 'msg': return void sock.onmessage({ data: e.data });
      case 'cut': sock.readyState = 3; return void sock.onclose({ code: e.code });
    } // prettier-ignore
  };
  p.do = (e) => {
    [p.log, p.answers] = [[], []];
    globalThis.__rec = p;
    globalThis.__page = p.page;
    const back = run(e);
    const w = coop.world;
    const s = coop.shift;
    // Dice are the page's, not the rules'.
    const thrown = p.log.map((x, i) => [x, i]).filter(([x]) => x[0] === 'dice').length;
    const dicey = thrown ? p.answers.filter((x) => Array.isArray(x)) : [];
    p.steps.push(dicey.length ? { ...e, answers: dicey } : e);
    const row = {
      sent: p.log.filter((x) => x[0] === 'send').map((x) => x[2]),
      back: back ?? null,
      status: coop.status,
    };
    if (w && (e.do === 'pump' || e.do === 'msg')) {
      ticks++;
      row.sum = s ? SS.shiftHash(s) : W.stateHash(w);
      Object.assign(row, {
        t: w.t,
        events: w.events.length,
        me: coop.me,
        at: w.officers.map(at),
        seated: w.officers.map((o) => !!o.seated),
        frames: w.frames.length,
      });
      if (s) row.calls = s.calls.map((c) => [c.incidentId, c.offeredAt, c.recording?.frames.length ?? null]);
      sums++;
    }
    p.out.push(row);
    return back;
  };
  Object.defineProperty(p, 'coop', { get: () => coop });
  return p;
}

function evening(name, seed, pick, seconds, { cut = 0, late = 1.2 } = {}) {
  const random = dice(seed * 31 + name.length);
  const lobby = new Lobby(content, dice(seed));
  let t = 0;
  const all = [player(dice(seed + 100)), player(dice(seed + 200))];
  for (const p of all) {
    p.lines = [];
    p.dialled = (sock) => {
      const l = { sock, up: [], down: [] };
      const later = (q, x) => q.push([t + 0.04, x]);
      let session = null;
      sock.up = (text) => later(l.up, ['msg', text]);
      sock.hung = () => later(l.up, ['bye']);
      l.server = (what, text) =>
        what === 'msg' ? session?.receive(text) : (session?.close(), (session = null));
      session = lobby.connect((m) => later(l.down, ['msg', JSON.stringify(m)]), () => later(l.down, ['cut', 4001])); // prettier-ignore
      later(l.down, ['opened']);
      p.lines.push(l);
    };
  }
  const [one, two] = all;
  const plan = [
    [0.2, () => one.do({ do: 'host', name: 'One', pick })],
    [late, () => two.do({ do: 'join', code: one.coop.code, name: 'Two' })],
    [1.6, () => one.do({ do: 'start' })],
    ...(cut ? [[cut, () => { const l = two.lines.at(-1); l.down.length = 0; l.dead = true; l.server('bye'); two.do({ do: 'cut', n: l.sock.n, code: 1006 }); }]] : []),
  ].sort((a, b) => a[0] - b[0]); // prettier-ignore
  for (let tick = 0; tick < seconds * 30; tick++) {
    t = tick / 30;
    while (plan.length && plan[0][0] <= t) plan.shift()[1]();
    for (const p of all)
      for (const l of p.lines) while (l.up.length && l.up[0][0] <= t) l.server(...l.up.shift()[1]);
    lobby.tickAll();
    for (const p of all) {
      for (const l of p.lines)
        while (l.down.length && l.down[0][0] <= t && !l.dead) {
          const [what, x] = l.down.shift()[1];
          p.do(
            what === 'msg'
              ? { do: 'msg', n: l.sock.n, data: x }
              : what === 'opened'
                ? { do: 'opened', n: l.sock.n }
                : { do: 'cut', n: l.sock.n, code: x },
          );
        }
      p.do({ do: 'ring', now: t });
      if (p.coop.status !== 'playing') continue;
      const w = p.coop.world;
      const me = w.officers[p.coop.me];
      if (tick % 20 === 0 || !p.held) {
        // Towards the nearest person, looking at them, so that things happen.
        const near = [w.driver, ...w.extras, ...w.civilians]
          .filter((x) => x?.pos)
          .sort(
            (a, b) =>
              Math.hypot(a.pos.x - me.pos.x, a.pos.z - me.pos.z) -
              Math.hypot(b.pos.x - me.pos.x, b.pos.z - me.pos.z),
          )[0];
        const yaw = near
          ? Math.atan2(-(near.pos.x - me.pos.x), -(near.pos.z - me.pos.z)) + random() * 0.1
          : random() * 6;
        p.held = { move: { x: random.pick([0, 0, 1, -1]), z: random.pick([1, 1, 0, -1]) }, yaw, pitch: random() * 0.2 - 0.1, sprint: random.chance(0.3), crouchToggle: false, aim: random.chance(0.3), fire: false, reload: false, flashlightToggle: false, interact: false, aid: false, clear: false, lean: random.pick([0, 0, 0, -1, 1]) }; // prettier-ignore
      }
      const input = { ...p.held };
      if (random.chance(0.12)) input[random.pick(KEYS)] = true;
      if (random.chance(0.02)) input.weapon = random.int(0, 4);
      if (random.chance(0.03)) input.command = random.pick(['out', 'hands', 'ground']);
      if (random.chance(0.01)) input.trunkGun = random.pick(['shotgun', 'rifle', 'return']);
      p.do({ do: 'input', input });
      p.do({ do: 'pump' });
      if (tick % 10 === 0) p.do({ do: 'predicted' });
    }
  }
  all.forEach((p, i) => put(`${name} ${seed} player ${i + 1}`, { steps: p.steps }, p.out));
}
const call = (id, seed, seconds, more) =>
  evening(id, seed, { incidentId: id, seed, driverMode: 'random' }, seconds, more);
call('traffic-stop', 1, 40, { late: 6 });
call('bank-heist', 11, 40, { cut: 15 });
call('alley-prowler', 7, 30);
call(content.real[0].id, 1, 25);
evening('shift', 7, { incidentId: 'traffic-stop', seed: 7, shift: { length: 600 } }, 90, {
  late: 5,
  cut: 30,
});
console.log(`old: ${ticks} pictures of the world, ${sums} sums`);
