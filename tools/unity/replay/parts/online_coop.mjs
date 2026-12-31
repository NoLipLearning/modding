// net/coop.ts, with the wire half of sim/src/net.ts, savedSeat.ts and sameScene.ts under it. Two kinds of evenings: real calls against
// the real server's rooms over a bad line, and hundreds of short ones where anything may happen in any order.
import { pinned, put } from '../kit.mjs';
import { dice, old, Player, root } from './online/old.mjs';
pinned('client/src/net/coop.ts', 'client/src/net/savedSeat.ts', 'client/src/net/sameScene.ts', 'client/src/net/lag.ts', 'sim/src/net.ts');

const { createCoop, Lobby, loadContent, ClientMsgSchema, REJOIN_MS } = await old(
  'coop',
  `export * from 'packages/client/src/net/coop.ts';
   export { Lobby } from 'packages/server/src/room.ts';
   export { loadContent } from 'packages/server/src/content.ts';
   export { ClientMsgSchema } from 'packages/sim/src/net.ts';`,
);
const content = (globalThis.__content = loadContent(root + 'content'));
const have = {
  incidents: [...content.catalog.incidents, ...content.real].map((i) => i.id),
  levels: Object.keys(content.catalog.levels),
};
/** Hands off the keys. */
const emptyInput = (yaw, pitch) => ({
  move: { x: 0, z: 0 }, yaw, pitch, sprint: false, crouchToggle: false, aim: false, fire: false, reload: false, flashlightToggle: false, interact: false, aid: false, clear: false,
}); // prettier-ignore
const met = {};
const count = (what) => (met[what] = (met[what] ?? 0) + 1);

/** A player with the old co-op in their page. */
function player(random, { rejoinMs = REJOIN_MS, leaves = false, bare = false } = {}) {
  const p = new Player(random);
  let watching = false;
  let coop;
  const id = (x) => p.id(x);
  const say = p.say;
  const hooks = {
    onRoom: () => say('room'),
    onStart: (w, me) => say('start', id(w), me),
    onStartShift: (s, me) => say('startShift', id(s), me),
    onShift: (s) => say('shift', id(s)),
    onWorld: (w) => say('world', id(w)),
    onError: (t) => say('error', p.junk ? '*' : t),
    onClose: () => say('closed', coop.rejoining),
    onWatch: (s) => say('watch', s),
    watching: () => (say('watching?'), watching),
    onEnd: () => say('end'),
    onStranded(why) {
      count('stranded ' + why);
      say('stranded', why);
      if (leaves && why === 'gone') coop.leave();
    },
    onSignal: (from, data) => say('signal', from, data),
  };
  const none = Object.fromEntries(['onRoom', 'onStart', 'onStartShift', 'onShift', 'onWorld', 'onError', 'onClose'].map((k) => [k, () => {}]));
  const input = { ...have, leaves, bare, url: 'ws://here/ws', rejoinMs };
  const make = () => (coop = createCoop(bare ? none : hooks, () => input.url, rejoinMs));
  make();
  const state = () => {
    const s = coop.lag.summary();
    return {
      status: coop.status, code: coop.code, id: coop.id, host: coop.isHost, me: coop.me, names: coop.names,
      players: coop.players.map((x) => ({ ...x, ping: coop.pingOf(x.id) ?? null })),
      mission: coop.mission, world: id(coop.world), shift: id(coop.shift), film: id(coop.world?.frames), callFilm: id(coop.shift?.call?.frames),
      films: coop.shift ? coop.shift.calls.map((c) => id(c.recording)) : null,
      ping: coop.pingMs, buffered: coop.buffered, rejoining: coop.rejoining, drop: coop.inLobbyDrop, stepIn: coop.canStepIn,
      lag: [s.ping.last, s.ping.avg, s.ping.min, s.ping.max, s.ping.jitter, s.ping.samples, s.resyncs, s.buffered, s.grade, s.verdict, s.server?.tickMs ?? -1, s.server?.rooms ?? -1],
    }; // prettier-ignore
  };
  const run = (e) => {
    const sock = p.page.sockets[e.n];
    switch (e.do) {
      case 'host': return void coop.host(e.name, e.pick);
      case 'join': return void coop.join(e.code, e.name);
      case 'start': return void coop.start(e.pick);
      case 'stop': return void coop.stop();
      case 'stepOut': return void coop.stepOut();
      case 'stepIn': return void coop.stepIn();
      case 'leave': return void coop.leave();
      case 'comeBack': return coop.comeBack();
      case 'input': return void coop.sendInput(e.input);
      case 'pump': return void coop.pump();
      case 'predicted': { const o = coop.predicted(); return o && { x: o.pos.x, z: o.pos.z }; }
      case 'since': return coop.sinceTick();
      case 'watch': return void coop.watch(e.state);
      case 'say': return void coop.signal(e.to, e.data);
      case 'ring': return void p.page.ring(e.now);
      case 'opened': sock.readyState = 1; return void sock.onopen();
      case 'msg': p.junk = e.junk; sock.onmessage({ data: e.data }); return void (p.junk = false);
      case 'cut': sock.readyState = 3; return void sock.onclose({ code: e.code });
      case 'reload': p.page.forget(); p.page.date += e.later; return void make();
      case 'watching': return void (watching = e.on);
      case 'store': return void (p.page.sessionStorage.broken = p.page.localStorage.broken = e.broken);
      case 'film': return void (coop.shift.calls[e.i].recording = p.films[e.rec]);
    } // prettier-ignore
  };
  p.films = {};
  p.do = (e) => {
    const back = p.step(e, () => run(e), state);
    for (const [what, , text] of p.log)
      if (what === 'send') {
        const m = JSON.parse(text);
        count('sent ' + m.t + (m.again ? ' again' : ''));
        if (p.real && !ClientMsgSchema.safeParse(m).success) throw Error('the server would not take ' + text);
      } else count(what);
    return back;
  };
  Object.defineProperty(p, 'coop', { get: () => coop });
  p.done = (name) => put(name, { ...input, steps: p.steps }, p.out);
  return p;
}

// ---- Real calls, the real rooms, a bad line ----
const KEYS = ['fire', 'aim', 'sprint', 'interact', 'crouchToggle', 'reload', 'flashlightToggle', 'answer', 'peek', 'kick', 'jump', 'shove', 'bandage', 'siren', 'firm'];
function evening(call, seed, pick, { late = false } = {}) {
  const random = dice(seed * 977 + call.length);
  let lobby = new Lobby(content, dice(seed));
  let t = 0;
  const all = [];
  const line = (p) => {
    p.real = true;
    p.dialled = (sock) => {
      // Everything takes its time and stays in order; now and then the line holds its breath.
      const lane = () => {
        const q = [];
        let last = 0;
        return { q, put: (x) => q.push([(last = Math.max(last, t + 0.03 + random() * 0.05 + (random.chance(0.01) ? 0.3 + random() * 0.9 : 0))), x]) };
      };
      const [up, down] = [lane(), lane()];
      let session = null;
      const l = { sock, up, down, dead: false, close: (code) => down.put(['cut', code]) };
      sock.up = (text) => up.put(['msg', text]);
      sock.hung = () => up.put(['bye']);
      l.server = (what, text) => {
        if (what === 'msg') session?.receive(text);
        else if (what === 'bye') {
          session?.close();
          session = null;
        }
      };
      l.open = () => {
        if (!lobby) return down.put(['cut', 1006]);
        const mine = lobby;
        session = mine.connect((m) => mine === lobby && down.put(['msg', JSON.stringify(m)]), () => l.close(4001));
        down.put(['opened']);
      };
      l.open();
      p.line = l;
      p.lines.push(l);
    };
    p.lines = [];
    return p;
  };
  const eric = line(player(dice(seed + 100)));
  const sam = line(player(dice(seed + 200), { leaves: true }));
  all.push(eric, sam);
  const plan = [
    [0.5, () => eric.do({ do: 'host', name: 'Eric', pick })],
    [late ? 6 : 1.2, () => sam.do({ do: 'join', code: ` ${eric.coop.code.toLowerCase()} `, name: 'Eric' })],
    [2, () => eric.do({ do: 'start' })],
    // Sam's copy goes wrong all by itself: the server's sum does not fit, and a fresh copy comes.
    [9, () => { if (sam.coop.world) sam.coop.world.officers[0].pos.x += 0.4; }],
    // Sam's line breaks, and finds back by itself.
    [11, () => { sam.line.dead = true; sam.line.server('bye'); sam.do({ do: 'cut', n: sam.line.sock.n, code: 1006 }); }],
    [17, () => sam.do({ do: 'stepOut' })],
    [18, () => sam.do({ do: 'stepIn' })],
    // Eric's line goes silent without a word: nobody tells him. He dials again and takes his seat back from his own dead line.
    [20, () => (eric.line.dead = true)],
    // The page is loaded again.
    [35, () => { sam.line.dead = true; sam.line.server('bye'); sam.do({ do: 'reload', later: 1500 }); sam.do({ do: 'comeBack' }); }],
    // The host walks out: the other one is host now, ends the call and starts it again.
    [38, () => eric.do({ do: 'leave' })],
    [39, () => sam.do({ do: 'stop' })],
    [40, () => sam.do({ do: 'start', pick })],
    // The server falls over, forgets everything and is there again a moment later.
    [42, () => { lobby = null; sam.line.dead = true; sam.do({ do: 'cut', n: sam.line.sock.n, code: 1006 }); }],
    [44, () => (lobby = new Lobby(content, dice(seed + 7)))],
    [49, () => sam.do({ do: 'start' })],
    [51, () => sam.do({ do: 'leave' })],
  ]; // prettier-ignore
  for (let tick = 0; tick < 52 * 30; tick++) {
    t = tick / 30;
    while (plan.length && plan[0][0] <= t) plan.shift()[1]();
    for (const p of all)
      for (const l of p.lines) while (l.up.q.length && l.up.q[0][0] <= t) {
        const [, m] = l.up.q.shift();
        if (!l.dead) l.server(...m);
      } // prettier-ignore
    lobby?.tickAll();
    for (const p of all) {
      for (const l of p.lines)
        while (l.down.q.length && l.down.q[0][0] <= t) {
          const [, [what, x]] = l.down.q.shift();
          const n = l.sock.n;
          if (l.dead || l.sock.readyState > 1) continue;
          if (what === 'msg') {
            const ev = JSON.parse(x);
            // How busy the machine is differs from run to run, but it goes in the same way on both sides.
            count('got ' + ev.t);
            p.do({ do: 'msg', n, data: x });
          } else if (what === 'opened') p.do({ do: 'opened', n });
          else p.do({ do: 'cut', n, code: x });
        }
      p.do({ do: 'ring', now: t });
      if (p.coop.status === 'playing') {
        if (tick % 3 === 0 || !p.held) {
          p.held = emptyInput(Math.sin(tick / 40) * 3, Math.sin(tick / 25) / 3);
          p.held.move = { x: random.pick([0, 0, 1, -1, 0.00002, 0.33333]), z: random.pick([0, 1, 1, -1]) };
          p.held.lean = random.pick([0, 0, -1, 0.5]);
        }
        const input = { ...p.held };
        if (random.chance(0.1)) input[random.pick(KEYS)] = true;
        if (random.chance(0.02)) input.weapon = random.int(0, 4);
        if (random.chance(0.02)) input.command = random.pick(['out', 'hands', 'ground']);
        p.do({ do: 'input', input });
        p.do({ do: 'pump' });
        if (tick % 15 === 0) p.do({ do: 'predicted' });
        if (tick % 40 === 0) p.do({ do: 'since' });
      }
    }
  }
  eric.done(`${call} ${seed} host`);
  sam.done(`${call} ${seed} guest`);
}

const real = content.real[0].id;
for (const [call, seed, more] of [
  ['traffic-stop', 1], ['traffic-stop', 7, { late: true }], ['bank-heist', 11, { late: true }], ['alley-prowler', 11], [real, 1],
]) evening(call, seed, { incidentId: call, seed, driverMode: 'random' }, more); // prettier-ignore
for (const seed of [1, 7]) evening('shift', seed, { incidentId: 'traffic-stop', seed, shift: { length: 600 } }, { late: seed === 7 });

// ---- Anything, in any order. The rules are small ones made here; what they answer goes to the C# as well. ----
const small = {
  restore(level, incident, snap) {
    if (snap.boom) throw Error(snap.boom);
    const officers = snap.officers.map((seated) => ({ pos: { x: 1, y: 0, z: 2 }, ...(seated ? { seated: 'driver' } : {}) }));
    return { incident, opts: snap.patrol ? { patrol: true } : {}, seed: snap.seed, t: snap.t, frames: [], events: [], officers, officer: officers[0], fpv: snap.fpv };
  },
  restoreShift(level, all, snap) {
    if (snap.boom) throw Error(snap.boom);
    const make = (s) => small.restore(level, all.find((i) => i.id === s.incidentId), s);
    return { patrol: make(snap.patrol), call: snap.call ? make(snap.call) : null, calls: snap.calls.map((c) => ({ ...c })) };
  },
  addOfficer: (w) => void w.officers.push({ pos: { x: 0, y: 0, z: 0 } }),
  setOfficerAway() {},
  stepAll(w, inputs) {
    if (inputs[0]?.yaw === 666) throw Error('the step broke');
    w.t += 1 / 30;
    w.events.push(0);
    w.frames.push({ t: w.t });
  },
  stateHash: () => 'fits',
  addShiftOfficer: (s) => small.addOfficer(s.call ?? s.patrol),
  setShiftOfficerAway() {},
  stepShift(s, inputs) {
    small.stepAll(s.call ?? s.patrol, inputs);
    if (inputs[0]?.yaw === 5) {
      if (s.call) {
        s.calls.at(-1).recording = { of: s.calls.length };
        s.call = null;
      } else {
        s.calls.push({ incidentId: 'traffic-stop', offeredAt: s.patrol.t });
        s.call = { ...small.restore(null, content.catalog.incidents[0], { officers: [false, false], seed: s.calls.length, t: 0 }) };
      }
    }
  },
  shiftHash: () => 'fits',
  fpvFlying: (w) => w.fpv,
  predictOfficer: (w, i, inputs) => ({ pos: { x: inputs.length, y: 0, z: inputs.reduce((s, x) => s + x.move.z, 0) } }),
}; // prettier-ignore
globalThis.__fake = small;

const NAMES = ['Eric', 'Sam', 'Officer', 'Officer 2', 'Zoë "Q" Å', '👮 Bob', 'a\\b\n', 'bell \u0007\u007f', '\u2028', ''];
const PICKS = [
  { incidentId: 'traffic-stop' }, { incidentId: 'bank-heist', seed: 4294967295, driverMode: 'flee', ragdoll: 'floppy' },
  { shift: { length: 900.5, mods: ['x'], freeRoam: true }, incidentId: 'traffic-stop' }, { incidentId: 'x', act: { spot: 'é', role: '1' }, horde: true },
]; // prettier-ignore
const CALLS = ['traffic-stop', 'bank-heist', 'alley-prowler'];
for (let seed = 1; seed <= 150; seed++) {
  const r = dice(seed * 7919);
  const p = player(dice(seed), { rejoinMs: r.pick([100, 3000]), leaves: r.chance(0.4), bare: seed % 50 === 0 });
  const LONG = r.chance(0.1);
  let now = 0;
  let code = 'WXYZ';
  let you = 'p1';
  let ackd = 0;
  const calls = [];
  const snap = () => ({
    incidentId: r.chance(0.03) ? 'no-such-call' : r.pick(CALLS), levelId: r.chance(0.03) ? 'nowhere' : 'route9',
    ...(r.chance(0.03) ? { boom: 'a bad copy' } : {}), patrol: r.chance(0.2), seed: r.int(1, 2), t: r.pick([0, 0.5, 3, 50]) + r(),
    officers: Array.from({ length: r.int(1, 4) }, () => r.chance(0.15)), fpv: r.chance(0.1), odd: { 7: 'x', a: 1e-7, 3: [null, true, 1e21, -0.1] },
  }); // prettier-ignore
  const shiftSnap = () => ({
    levelId: r.chance(0.05) ? 'nowhere' : 'route9', ...(r.chance(0.03) ? { boom: 'a bad shift' } : {}),
    patrol: { ...snap(), boom: undefined, incidentId: 'traffic-stop', patrol: true, seed: 1 }, call: r.chance(0.6) ? { ...snap(), boom: undefined, incidentId: 'traffic-stop' } : null,
    calls: calls.slice(0, r.int(0, calls.length)).map((c) => (r.chance(0.1) ? { ...c, offeredAt: c.offeredAt + 1 } : c)),
  }); // prettier-ignore
  for (let i = 0; i < 4; i++) calls.push({ incidentId: r.pick(CALLS), offeredAt: r.int(1, 100) + 0.25 });
  const room = () => {
    const n = r.int(1, 4);
    const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + (i + 1), name: r.pick(NAMES), host: i === 0, oi: r.int(-1, 3) }));
    if (r.chance(0.2)) you = 'p' + r.int(1, 5);
    if (r.chance(0.1)) code = r.pick(['WXYZ', 'QRST']);
    return { t: 'room', code, you, players, playing: r.chance(0.5), mission: r.pick(PICKS) };
  };
  const wire = () => ({ y: r.pick([0, 0, 1.5, 5, r.chance(0.1) ? 666 : 0]), p: -0.25, ...(r.chance(0.5) ? { mz: 1, s: 1 } : {}), ...(r.chance(0.1) ? { cmd: 'hands', ln: -0.5, w: 0, tg: 'return', ak: 'q:1', q: 3 } : {}) });
  const messages = {
    room: () => room(),
    start: () => ({ t: 'start', ...(r.chance(0.4) ? { shift: shiftSnap() } : { snap: snap() }), you: r.int(0, 2), names: Array.from({ length: 3 }, () => r.pick(NAMES)) }),
    tick: () => ({
      t: 'tick', tick: i, inputs: Array.from({ length: r.int(1, 3) }, wire), acks: [r.int(0, 3), (ackd += r.int(0, 1)), 0].slice(0, r.int(1, 3)),
      ...(r.chance(0.05) ? { joins: [r.pick(NAMES), 'Late'] } : {}), ...(r.chance(0.05) ? { away: [0, 1] } : {}), ...(r.chance(0.05) ? { back: [1] } : {}),
      ...(r.chance(0.2) ? { hash: r.chance(0.7) ? 'fits' : 'other' } : {}),
    }),
    snap: () => ({ t: 'snap', ...(p.coop.shift && r.chance(0.9) ? { shift: shiftSnap() } : { snap: snap() }), tick: 5 }),
    end: () => ({ t: 'end' }),
    error: () => ({ t: 'error', code: r.pick(['noRoom', 'noRoom', 'full', 'bad', 'notHost', 'version']), text: r.pick(['No room called "WXYZ"', 'Full – sorry']) }),
    pong: () => ({
      t: 'pong', at: Math.max(0, now * 1000 - r.int(5, r.pick([90, 300]))),
      ...(r.chance(0.5) ? { load: { tickMs: r(), tickMaxMs: 3, busy: r() * 0.9, skipped: r.chance(0.1) ? 2 : 0, rooms: r.int(1, 3) } } : {}),
      ...(r.chance(0.5) ? { mates: [{ id: 'p1', ms: 31.5 }, { id: 'p2', ms: r.int(1, 99) }] } : {}),
    }),
    watch: () => ({ t: 'watch', state: { on: true, t: 3.25, paused: false, ...(r.chance(0.5) ? { n: 1, phase: 'play', dispatch: false, holdIndex: -1, elapsed: 0.5, directorCam: 0, seekId: 9 } : {}) } }),
    signal: () => ({ t: 'signal', from: 'p2', data: r.pick([{ kind: 'hello' }, { kind: 'radio', on: true }, null, 5, 'x']) }),
  }; // prettier-ignore
  let i = 0;
  const ring = (dt) => p.do({ do: 'ring', now: (now += dt) });
  for (; i < (LONG ? 500 : 130); i++) {
    const socks = p.page.sockets;
    const s = socks.at(-1);
    const playing = p.coop.status === 'playing';
    // A pump whose step breaks throws at whoever called it, and does so in both.
    const pump = () => p.do({ do: 'pump' });
    const hung = socks.find((x) => x.readyState === 2);
    if (hung && r.chance(0.2)) p.do({ do: 'cut', n: hung.n, code: 1000 });
    if (s?.readyState === 0 && r.chance(0.7)) {
      p.do(r.chance(0.8) ? { do: 'opened', n: s.n } : { do: 'cut', n: s.n, code: 1006 });
      continue;
    }
    if (s?.readyState === 1 && r.chance(0.55)) {
      const kind = playing
        ? r.pick(['tick', 'tick', 'tick', 'tick', 'tick', 'tick', 'tick', 'snap', 'room', 'start', 'end', 'pong', 'watch', 'signal', 'error'])
        : r.pick(['room', 'room', 'room', 'start', 'start', 'error', 'pong', 'tick', 'snap', 'end', 'watch', 'signal']); // prettier-ignore
      const many = kind === 'tick' && r.chance(0.08) ? 34 : 1;
      for (let k = 0; k < many; k++) p.do({ do: 'msg', n: s.n, data: JSON.stringify(messages[kind]()) });
      continue;
    }
    if (s?.readyState === 1 && r.chance(0.03)) {
      p.do({ do: 'msg', n: s.n, junk: true, data: r.pick(['not json', 'null', '{}', '[]', '5', '{"t":"later"}', '{"t":"tick",}', '']) });
      continue;
    }
    if (s?.readyState === 1 && r.chance(0.06)) {
      p.do({ do: 'cut', n: s.n, code: r.pick([1006, 1006, 1001, 4001]) });
      continue;
    }
    const calls = p.coop.shift?.calls;
    const what = r.pick([
      'ring', 'ring', 'ring', 'ring', 'pump', 'pump', 'pump', 'input', 'input', 'input', 'predicted', 'predicted', 'since', 'watch', 'say', 'start', 'stop', 'stepOut', 'stepIn',
      'leave', 'host', 'join', 'join', 'comeBack', 'reload', 'watching', 'store', 'film', 'film', 'silence',
    ]); // prettier-ignore
    if (what === 'ring') ring(r.pick([1 / 30, 0.1, 1, 2, 3.1]));
    else if (what === 'silence') {
      if (r.chance(0.4)) for (let k = 0; k < 8; k++) ring(2);
      else if (r.chance(0.1) && LONG) for (let k = 0; k < 210; k++) {
        ring(3.1);
        const x = p.page.sockets.at(-1);
        if (x?.readyState === 0) p.do({ do: 'cut', n: x.n, code: 1006 });
      } // prettier-ignore
    } else if (what === 'pump') pump();
    else if (what === 'input') {
      const input = emptyInput(r() * 7 - 3.5, r.pick([0, -0.00001, 1.23456789]));
      for (const k of KEYS) if (r.chance(0.1)) input[k] = true;
      Object.assign(input, r.pick([{}, { move: { x: -0.707106, z: 0.00004 } }, { weapon: 0, trunkGun: 'rifle', carRadio: true }, { command: 'hands', ask: 'fact_1', lean: -0.33333 }]));
      for (let k = r.chance(0.1) ? 70 : 1; k > 0; k--) p.do({ do: 'input', input });
    } else if (what === 'watch') p.do({ do: 'watch', state: r.pick([
        { on: false, t: 0, paused: false },
        { on: true, t: 12.345678901234, paused: true, seekId: 3, directorCam: 1, phase: 'intro', dispatch: true, holdIndex: -1, elapsed: 0.1 + 0.2 },
        { on: true, t: 1e-7, paused: false, seekId: 0, directorCam: 0, phase: 'play', dispatch: false, holdIndex: 4, elapsed: 0, n: 2 },
      ]) }); // prettier-ignore
    else if (what === 'say') p.do({ do: 'say', to: 'p2', data: r.pick([{ kind: 'radio', on: true }, { kind: 'sdp', sdp: { type: 'offer', sdp: 'v=0\r\no=- "1"\t</script>' }, n: 'é' }]) });
    else if (what === 'start') p.do({ do: 'start', ...(r.chance(0.5) ? { pick: r.pick(PICKS) } : {}) });
    else if (what === 'leave') { if (r.chance(0.4)) p.do({ do: 'leave' }); }
    else if (what === 'host') { if (p.coop.status === 'idle' || r.chance(0.1)) p.do({ do: 'host', name: r.pick(NAMES), pick: r.pick(PICKS) }); }
    else if (what === 'join') { if (p.coop.status === 'idle' || r.chance(0.1)) p.do({ do: 'join', code: r.pick([' wxyz ', 'WXYZ', 'qrst\n', 'wxyß', '\ufeffwxyz']), name: r.pick(NAMES) }); }
    else if (what === 'reload') {
      if (r.chance(0.4)) {
        for (const x of p.page.sockets) x.readyState = 3;
        p.do({ do: 'reload', later: r.pick([500, 500, 5000, 599_000, 601_000]) });
        if (r.chance(0.8)) p.do({ do: 'comeBack' });
      }
    } else if (what === 'watching') p.do({ do: 'watching', on: r.chance(0.5) });
    else if (what === 'store') { if (r.chance(0.2)) p.do({ do: 'store', broken: r.chance(0.4) }); }
    else if (what === 'film') {
      if (!calls?.length) continue;
      const k = r.int(0, calls.length - 1);
      const film = { film: true };
      const rec = p.id(film, 'r');
      p.films[rec] = film;
      p.do({ do: 'film', i: k, rec });
    } else p.do({ do: what });
  }
  p.done('anything ' + seed);
}
console.log('met: ' + Object.entries(met).sort().map(([k, n]) => `${k} ${n}`).join(', '));
const must = ['stranded over', 'stranded gone', 'stranded back', 'stranded reopened', 'sent host again', 'sent resync', 'got snap', 'restoreShift', 'shiftHash', 'predict', 'shift', 'world'];
for (const m of must) if (!met[m]) throw Error('never happened: ' + m);
