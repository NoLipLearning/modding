// The small files of net/: lag.ts, lan.ts, sameScene.ts, savedSeat.ts, voiceMix.ts, the addresses at the top of coop.ts and the wire
// form of an input (sim/src/net.ts).
import { pinned, put } from '../kit.mjs';
import { dice, old, Player } from './online/old.mjs';
import { said } from '../../../../packages/unity/build/said.mjs';
pinned('client/src/net/lag.ts', 'client/src/net/lan.ts', 'client/src/net/sameScene.ts', 'client/src/net/savedSeat.ts', 'client/src/net/voiceMix.ts', 'client/src/net/coop.ts', 'sim/src/net.ts');

const all = (more) => old('small' + (more ? '-said' : ''), `
  export * as lag from 'packages/client/src/net/lag.ts';
  export * as lan from 'packages/client/src/net/lan.ts';
  export * as scene from 'packages/client/src/net/sameScene.ts';
  export * as seat from 'packages/client/src/net/savedSeat.ts';
  export * as mix from 'packages/client/src/net/voiceMix.ts';
  export * as coop from 'packages/client/src/net/coop.ts';
  export { toWire, fromWire } from 'packages/sim/src/net.ts';`, more); // prettier-ignore
const { lag, lan, scene, seat, mix, coop, toWire, fromWire } = await all();
const inUnity = await all({ plugins: [said], env: { VITE_GAME_URL: 'http://game.example/' } });

// ---- lag ----
for (let seed = 1; seed <= 60; seed++) {
  const r = dice(seed);
  const m = new lag.LagMeter();
  const [steps, out] = [[], []];
  const base = r.pick([0, 30, 100, 109.5, 190, 300]);
  const wild = r.pick([0, 5, 60, 130]);
  for (let i = 0; i < 50; i++) {
    const what = r.pick(['pong', 'pong', 'pong', 'pong', 'resync', 'buffer', 'look']);
    const s = { do: what };
    if (what === 'pong') {
      s.ms = r.pick([base, base + r() * wild, base + 0.5]);
      if (r.chance(0.3)) s.load = { tickMs: r.pick([1.5, 0, 12.25]), tickMaxMs: r() * 40, busy: r.pick([0.1, 0.5, 0.79999, 0.8, 0.125, 0.005]), skipped: r.chance(0.05) ? 3 : 0, rooms: r.int(1, 3) };
      m.pong(s.ms, s.load);
    } else if (what === 'resync') { if (seed % 3) m.resync(); else s.do = 'look'; }
    else if (what === 'buffer') m.buffer((s.n = r.int(0, 9)));
    const x = m.summary();
    const ctx = { room: r.pick(['WXYZ', '']), players: r.int(0, 4), when: 1767225600000 + r.int(0, 1e10), ...(r.chance(0.5) ? { fps: r() * 144 } : {}) };
    Object.assign(s, ctx);
    steps.push(s);
    out.push({ last: m.last, ping: x.ping, server: x.server, resyncs: x.resyncs, buffered: x.buffered, grade: x.grade, verdict: x.verdict, text: lag.lagReport(x, { ...ctx, when: new Date(ctx.when) }) });
  }
  put('lag ' + seed, steps, out);
} // prettier-ignore

// ---- lan ----
{
  const r = dice(5);
  const hosts = [['0.0.0.0', 8787], ['255.255.255.255', 8790], ['192.168.1.20', 8787], ['10.0.0.256', 8787], ['10.0.0', 8787], ['a.b.c.d', 8787], ['1.2.3.4', 8786], ['1.2.3.4', 8791], ['1.2.3.-4', 8787], ['1.2.3.4.5', 8788], ['', 8788], ['1..3.4', 8788], [' 1.2.3.4 ', 8789], ['1.5.2.2', 8787], ['1.2.3.4e0', 8787], ['1.2.3', 8787]];
  for (let i = 0; i < 400; i++) hosts.push([[0, 0, 0, 0].map(() => r.int(0, 255)).join('.'), 8787 + r.int(0, 3)]);
  const codes = ['', 'wxyz', ' W-x y.Z ', 'WX1Z', 'straße', 'waß', 'ﬁﬂ', 'ﬃa', 'ıabc', 'ſabc', 'ŉxyz', 'ǰab c', 'ẖẗẘẙ', 'ẚbcd', 'ﬅﬆ', 'éwxyz', '99999999WXY', '99999999999', 'AAAA-AAA-WXYZ', 'AAAA-AA1-WXYZ', 'aaaa-aaa-wx2z', 'WXYZW', '９９９９', 'ⅣWXYZ'];
  for (const [ip, port] of hosts.slice(0, 200)) { const c = lan.lanCode({ ip, port }, 'wxyz'); codes.push(c, c.toLowerCase().replaceAll('-', ' ')); }
  put('lan hosts', hosts, hosts.map(([ip, port]) => { const h = { ip, port }; return [lan.encodeLan(h), lan.lanCode(h, 'waßz'), lan.lanWs(h), lan.lanPage(h, 'WXYZ')]; }));
  put('lan codes', codes, codes.map((c) => { const x = lan.readJoinCode(c); return x && { room: x.room, host: x.host }; }));
  const nets = ['AAAAAAA', '9999999', 'IAAAAAA', 'AAAAAA', 'aaaaaaa', ...codes.map((c) => c.replaceAll('-', '').slice(0, 7))];
  put('lan nets', nets, nets.map((n) => lan.decodeLan(n)));
} // prettier-ignore

// ---- sameScene ----
{
  const w = (id, seed, patrol, t, n) => ({ incident: { id }, seed, opts: patrol === undefined ? {} : { patrol }, t, events: Array(n) });
  const worlds = [null, w('a', 1, undefined, 0, 4), w('a', 1, false, 2, 5), w('a', 1, true, 2.01, 6), w('a', 2, undefined, 99, 7), w('b', 1, undefined, 3, 0)];
  const plain = worlds.map((x) => x && { id: x.incident.id, seed: x.seed, patrol: !!x.opts.patrol, t: x.t, n: x.events.length });
  put('scenes', plain, worlds.slice(1).map((b) => [worlds.map((a) => scene.sameScene(a, b)), scene.eventsPast(b, true), scene.eventsPast(b, false)]));
} // prettier-ignore

// ---- savedSeat ----
for (let seed = 1; seed <= 120; seed++) {
  const r = dice(seed + 9000);
  const p = new Player(dice(seed));
  const NAMES = ['Officer', 'Officer 2', 'Officer 22', 'Officer 2x', 'Officer ', 'Sam', '', 'É "x"', 'Officer ٣', 'Officer 2\n'];
  const some = () => ({
    code: r.pick(['WXYZ', 'WXYZ', 'QRST', '']), name: r.pick(NAMES), key: r.pick(['k1', 'k2', '']), lobby: r.chance(0.5),
    ...(r.chance(0.6) ? { mission: { incidentId: 'x', seed: 4 } } : {}), ...(r.chance(0.6) ? { names: ['Eric', 'É'] } : {}),
  }); // prettier-ignore
  for (let i = 0; i < 40; i++) {
    const e = { do: r.pick(['save', 'save', 'clear', 'saved', 'saved', 'key', 'keep', 'keepSaved', 'take', 'take', 'take', 'later', 'put', 'broken']) };
    if (e.do === 'save' || e.do === 'keep') e.seat = some();
    if (e.do === 'take') Object.assign(e, { code: r.pick(['WXYZ', 'QRST']), name: r.pick(['Officer', 'Officer', 'Sam', 'É "x"', '']) });
    if (e.do === 'later') e.ms = r.pick([1, 1000, 599_999, 600_000, 300_000]);
    if (e.do === 'put') Object.assign(e, { store: r.pick(['session', 'local']), text: r.pick(['', 'null', '5', '[]', '"x"', 'junk', '{"code":"WXYZ"}', '{"code":"WXYZ","name":"Sam","key":"k"}', `{"at":${1767225600000 + 9e9},"more":{"a":[1]},"code":"WXYZ","name":"Sam","key":"k","lobby":true}`]) });
    if (e.do === 'broken') e.on = r.chance(0.3);
    const page = p.page;
    const back = () => {
      switch (e.do) {
        case 'save': return void seat.saveSeat(e.seat);
        case 'clear': return void seat.clearSeat();
        case 'saved': { const s = seat.savedSeat(); return s && [s.code, s.name, s.key, s.at, !!s.lobby, s.mission ?? null, s.names ?? null]; }
        case 'key': return seat.newKey();
        case 'keep': return void seat.keepForLater(e.seat);
        case 'keepSaved': return void seat.keepForLater();
        case 'take': return seat.takeLeft(e.code, e.name);
        case 'later': return void (page.date += e.ms);
        case 'put': return void (e.store === 'local' ? page.localStorage : page.sessionStorage).all.set(e.store === 'local' ? 'plpd.seatLeft' : 'plpd.seat', e.text);
        case 'broken': return void (page.localStorage.broken = page.sessionStorage.broken = e.on);
      }
    };
    p.step(e, back, () => 0);
  }
  put('seat ' + seed, p.steps, p.out.map((o) => ({ log: o.log, back: o.back })));
} // prettier-ignore

// ---- voiceMix ----
{
  const r = dice(77);
  const dists = [0, 2.5, 2.500001, 22, 21.9999, 1e9, ...Array.from({ length: 200 }, () => r() * 25)];
  put('gain', dists, dists.map(mix.proximityGain));
  const ids = ['p1', 'p2', 'p10', 'p02', 'x', '', 'q1', 'a1b2', 'P1', 'p99999999999999999999'];
  put('first', ids, ids.map((a) => ids.map((b) => mix.callsFirst(a, b))));
  const mixes = Array.from({ length: 300 }, () => ({ dist: r.pick([r() * 25, 1, 1e9]), radio: r.chance(0.5), muted: r.chance(0.1), alive: r.chance(0.9), walled: r.chance(0.4), ...(r.chance(0.7) ? { volume: r.pick([0, 0.5, 2, 3, -1, r() * 2]) } : {}) }));
  put('mixes', mixes, mixes.map(mix.teammateMix));
  const relays = [{}, { url: '' }, { url: '  ' }, { url: 'turn:a.b:3478' }, { url: ' turn:a , ,turns:b?x=1&y="2", ', user: 'u', pass: 'p' }, { url: 'turn:a', user: '', pass: 'p' }];
  put('ice', relays, relays.map((x) => JSON.stringify(mix.iceConfig(x))));
  const mics = [[], [128, 128], [0, 255, 128], [130, 126, 128, 129], ...Array.from({ length: 60 }, () => { const loud = r.int(0, 127); return Array.from({ length: 64 }, () => 128 + r.int(-loud, loud)); })];
  put('mic', mics, mics.map(mix.micLevel));
  const troubles = ['off', 'asking', 'on', 'denied', 'unsupported'].flatMap((m) => [[], [{ name: 'Sam', state: 'connected' }], [{ name: 'Sam', state: 'failed' }, { name: 'É', state: 'new' }, { name: 'Bob', state: 'failed' }]].map((peers) => ({ mic: m, peers })));
  put('trouble', troubles, troubles.map((x) => [mix.voiceTrouble(x.mic, x.peers), inUnity.mix.voiceTrouble(x.mic, x.peers)]));
  put('numbers', 0, [mix.NEAR, mix.FAR, mix.MUFFLED_GAIN, mix.MUFFLED_CUTOFF, mix.OPEN_CUTOFF, mix.HEARD_LEVEL, mix.STUN, coop.BUFFER_TARGET, coop.REJOIN_MS, coop.REJOIN_TRIES, seat.SEAT_MS, lan.LAN_PORT, lan.LAN_PORT_TRIES]);
} // prettier-ignore

// ---- where the server is, and the link to a room ----
{
  const at = (href, extra = {}) => { const u = new globalThis.URL(href); return { href: u.href, protocol: u.protocol, host: u.host, hostname: u.hostname, search: u.search, ...extra }; };
  const places = [
    at('http://localhost:5173/'), at('https://game.example/play/?room=ABCD&test=1#top'), at('http://192.168.1.5:8787/?server=ws%3A%2F%2Fa%3A1%2Fws&x=1'), at('https://x.y/?server='), at('https://x.y/a.html?test=a+b%20%C3%A9%2B*~&server=ws://h/w?s=1&server=no'),
    at('https://x.y/?&&=3&te%73t=%zz%4'), { href: '', protocol: 'app:', host: '', hostname: '', search: '' }, { href: 'file:///C:/x.html', protocol: 'file:', host: '', hostname: '', search: '' },
  ];
  for (const [name, c, online] of [['the web', coop, 'https://critical-incident.onrender.com'], ['another address', inUnity.coop, 'http://game.example/']])
    put('address ' + name, { places, online }, places.map((p) => {
      const doc = (meta) => ({ querySelector: () => (meta === null ? null : { getAttribute: () => meta }) });
      const out = [c.serverUrl(p, doc(null)), c.serverUrl(p, doc('same-origin')), c.serverUrl(p, doc('')), c.serverUrl(p, null), p.href ? c.joinLink('WXYZ', p) : null];
      c.useServer('ws://picked/ws');
      out.push(c.serverUrl(p, null));
      c.useServer(null);
      return out;
    }));
} // prettier-ignore

// ---- an input on the wire: the very letters ----
{
  const r = dice(31);
  const flags = ['sprint', 'crouchToggle', 'aim', 'fire', 'reload', 'flashlightToggle', 'interact', 'aid', 'clear', 'firm', 'peek', 'kick', 'answer', 'siren', 'carRadio', 'bandage', 'shove', 'jump'];
  const odd = [0, -0.00001, 0.00005, -0.00005, 1.23455, -1.23455, 1e-9, 1, -1, Math.PI, 1000, 0.1 + 0.2];
  const inputs = Array.from({ length: 1500 }, () => {
    const n = () => (r.chance(0.4) ? r.pick(odd) : r() * 8 - 4);
    const i = { move: { x: r.chance(0.5) ? 0 : n(), z: n() }, yaw: n(), pitch: n() };
    for (const f of flags) i[f] = r.chance(0.3);
    if (r.chance(0.3)) i.weapon = r.int(0, 4);
    if (r.chance(0.3)) i.command = r.pick(['hands', '']);
    if (r.chance(0.3)) i.ask = r.pick(['callout:x', '']);
    if (r.chance(0.3)) i.lean = n();
    if (r.chance(0.2)) i.trunkGun = r.pick(['rifle', 'return']);
    return i;
  });
  put('wire', inputs, inputs.map((i) => { const w = toWire(i); const text = JSON.stringify(w); return [text, fromWire(JSON.parse(text)), JSON.stringify(toWire(fromWire(w)))]; }));
} // prettier-ignore
