// net/voice.ts: who rings whom, what goes to and fro through the server, how loud everybody is. The links (RTCPeerConnection), the
// microphone and the sound are stood in for; every one of their answers comes when this file says so, also late, twice or never.
import { pinned, put } from '../kit.mjs';
import { dice, old, Player } from './online/old.mjs';
import { said } from '../../../../packages/unity/build/said.mjs';
pinned('client/src/net/voice.ts', 'client/src/net/voiceMix.ts');
// The words of voiceMix.ts as Unity has them today (build/said.mjs); the file itself is left as it is.
const words = {
  name: 'words',
  setup: (b) => said.setup({ onLoad: (_, f) => b.onLoad({ filter: /[\\/]net[\\/]voiceMix\.ts$/ }, f) }),
};
const relay = { VITE_TURN_URL: 'turn:a.b:3478, turns:a.b', VITE_TURN_USER: 'u', VITE_TURN_PASS: 'p' };
const { createVoice, iceConfig } = await old('voice', `
  export { createVoice } from 'packages/client/src/net/voice.ts';
  export { iceConfig } from 'packages/client/src/net/voiceMix.ts';`, { plugins: [words], env: relay, also: ['navigator', 'Math.random'] }); // prettier-ignore
const ice = iceConfig({ url: relay.VITE_TURN_URL, user: 'u', pass: 'p' });

let me; // whose turn it is
globalThis.RTCPeerConnection = class {
  connectionState = 'new';
  localDescription = null;
  constructor(config) {
    this.n = me.pcs.push(this) - 1;
    me.p.say('pc', this.n, config);
  }
  op(what, d) {
    const i = me.ops.length;
    me.p.say('op', i, this.n, what, d);
    return new Promise((yes, no) => me.ops.push({ yes, no, what }));
  }
  addTrack(t, stream) {
    if (stream !== me.stream || !stream.tracks.includes(t)) throw Error('not the microphone');
    me.p.say('talk', this.n);
  }
  addTransceiver(kind, how) {
    if (kind !== 'audio' || how.direction !== 'recvonly') throw Error('not only listening');
    me.p.say('listen', this.n);
  }
  createOffer = () => this.op('offer');
  createAnswer = () => this.op('answer');
  setLocalDescription(d) {
    this.localDescription = { ...d, toJSON: () => d };
    return this.op('local', d);
  }
  setRemoteDescription = (d) => this.op('remote', d);
  addIceCandidate = (c) => this.op('ice', c);
  close() {
    me.p.say('close', this.n);
    this.connectionState = 'closed';
  }
};
globalThis.MediaStream = class {};
globalThis.Audio = class {
  play() {
    if (!this.muted || !this.srcObject) throw Error('a friend is heard twice');
    return Promise.reject(Error('not allowed'));
  }
};
class Field {}
globalThis.HTMLInputElement = Field;
globalThis.HTMLTextAreaElement = class {};
globalThis.document = { activeElement: null };
globalThis.window = { addEventListener: (type, f) => (me.keys[type] = f) };

// Web Audio, as far as it goes: which part leads where, and what its knobs are turned to.
class Part {
  to = [];
  constructor(kind, knobs) {
    this.kind = kind;
    for (const k of knobs) this[k] = { value: undefined, part: this, setTargetAtTime: (v, t, slide) => me.p.say(this.role, this.n, v, t, slide) };
  }
  connect(x) {
    this.to.push(x);
    if (x.bus === 'radio') me.route(this);
    return x;
  }
  disconnect() {
    this.off = true;
    if (this.role === 'radio' && !this.all.every((x) => x.off)) throw Error('a part of a friend stays');
    if (this.role === 'radio') me.p.say('disconnect', this.n);
  }
}
const ctx = {
  get currentTime() { return me.p.page.seconds; },
  createMediaStreamSource: (s) => Object.assign(new Part('source', []), { voice: s.voice }),
  createGain: () => new Part('gain', ['gain']),
  createPanner: () => new Part('panner', ['positionX', 'positionY', 'positionZ']),
  createBiquadFilter: () => new Part('filter', ['frequency', 'Q']),
}; // prettier-ignore
const buses = { ctx, sfx: { bus: 'sfx' }, radio: { bus: 'radio' }, dry: { bus: 'dry' } };
globalThis.__sfx = {
  audioGraph: () => (me.sound ? buses : null),
  friendGraph: () => {
    if (!me.sound) return null;
    const made = [];
    const watch = (f) => (...a) => { const x = f(...a); made.push(x); return x; };
    const c = Object.create(ctx, { currentTime: { get: () => ctx.currentTime } });
    for (const k of ['createMediaStreamSource', 'createGain', 'createPanner', 'createBiquadFilter']) c[k] = watch(ctx[k]);
    me.made = made;
    return { ctx: c, sfx: buses.sfx, radio: buses.radio };
  },
  squelch: (on) => me.p.say('squelch', on),
  addMicToClip: (m, live) => { me.live = live; me.p.say('clip', live()); if (me.clipBreaks) throw Error('no clip'); },
}; // prettier-ignore

const NAMES = { p1: 'Eric', p2: 'Sam', p3: 'Sam', p4: 'Zoë', p10: 'Bob' };
let n = 0;
for (let seed = 1; seed <= 500; seed++) {
  const r = dice(seed * 31);
  const p = new Player(dice(seed));
  let voices = 0;
  me = {
    p, pcs: [], ops: [], keys: {}, sound: true, live: null, stream: null, asks: [],
    /** The last part of a new voice is in place: is it all there, and how do its knobs stand? */
    route(radio) {
      const all = me.made;
      const [source, prox, pan, muffle] = [all.find((x) => x.kind === 'source'), ...source_(all)];
      const id = voices++;
      if (all.length !== 5 || muffle.to[0] !== pan || pan.to[0] !== buses.sfx || prox.to.length + muffle.to.length + pan.to.length !== 3) throw Error('the voice goes another way');
      for (const [role, x] of Object.entries({ source, prox, muffle, pan, radio })) Object.assign(x, { role, n: id, all });
      const xyz = {};
      for (const k of ['positionX', 'positionY', 'positionZ']) Object.defineProperty(pan[k], 'value', { set(v) { xyz[k] = v; if (k === 'positionZ') p.say('place', id, xyz.positionX, xyz.positionY, v); } });
      p.say('attach', source.voice, { Prox: prox.gain.value, Radio: radio.gain.value, Filter: muffle.type, Cutoff: muffle.frequency.value, Q: muffle.Q.value, Panning: pan.panningModel, Distance: pan.distanceModel, Rolloff: pan.rolloffFactor });
    },
  }; // prettier-ignore
  function source_(all) {
    const s = all.find((x) => x.kind === 'source');
    const prox = s.to[0];
    const muffle = prox.to[0];
    return [prox, all.find((x) => x.kind === 'panner'), muffle];
  }
  const supported = !r.chance(0.1);
  p.page.navigator = supported ? { mediaDevices: { getUserMedia(how) {
    const { echoCancellation: a, noiseSuppression: b, autoGainControl: c } = how.audio;
    if (!a || !b || !c) throw Error('a raw microphone');
    p.say('ask mic');
    return new Promise((yes, no) => me.asks.push({ yes, no }));
  } } } : {}; // prettier-ignore
  p.page.random = () => {
    const v = r();
    p.ask(['ring'], () => v, (x) => x.toString(36).slice(2));
    return v;
  };
  const my = r.pick(['p1', 'p2', 'p3', 'p10']);
  const coop = { id: my, players: [{ id: my, name: NAMES[my], oi: 0 }], signal: (to, data) => p.say('signal', to, data) };
  let world = null;
  globalThis.__fake = { lineOfSight: () => r.chance(0.6) };
  const v = createVoice(coop, () => world);
  const state = () => {
    const i = v.info();
    return { mic: i.mic, selfMuted: v.selfMuted, talking: v.talking, trouble: v.trouble(), peers: i.peers, on: me.stream?.tracks[0].enabled ?? null, live: me.live?.() ?? null, muted: v.muted('p2'), volume: v.volume('p3') };
  };
  /** What each friend's last ring from us was called, and theirs to us. */
  const rings = {};
  const doing = {
    room: (e) => (coop.players = e.players),
    start: () => v.start(),
    stop: () => v.stop(),
    sync: () => v.sync(),
    sound: (e) => (me.sound = e.on),
    heard: (e) => v.onSignal(e.from, e.data),
    down: (e) => me.keys.keydown({ code: e.code, repeat: e.repeat }),
    up: (e) => me.keys.keyup({ code: e.code }),
    blur: () => me.keys.blur(),
    typing: (e) => (globalThis.document.activeElement = e.on ? new Field() : null),
    mute: (e) => v.mute(e.id, e.on),
    volume: (e) => v.setVolume(e.id, e.v === 'lots' ? Infinity : e.v),
    mic(e) {
      const a = me.asks[e.i];
      if (!e.ok) return a.no(Error('denied'));
      const track = { enabled: true };
      me.stream = { tracks: [track], getTracks: () => [track], getAudioTracks: () => [track] };
      me.clipBreaks = e.breaks;
      a.yes(me.stream);
    },
    op: (e) => (e.ok ? me.ops[e.i].yes(e.d) : me.ops[e.i].no(Error('no'))),
    track: (e) => me.pcs[e.n].ontrack({ streams: [{ voice: e.voice }], track: {} }),
    address: (e) => me.pcs[e.n].onicecandidate({ candidate: e.c && { ...e.c, toJSON: () => e.c } }),
    state: (e) => (me.pcs[e.n].connectionState = e.state),
    look(e) {
      p.page.seconds = e.now;
      const officers = e.officers;
      world = officers && { officers, officer: officers[e.me], incident: { id: 'x' } };
      if (world) p.id(world, 'w');
      v.update();
    },
  }; // prettier-ignore
  doing.typing({ on: false });
  const go = async (e) => {
    await p.stepSoon(e, () => doing[e.do](e), state);
    for (const l of p.log) if (l[0] === 'signal' && l[2].n) rings[l[1]] = l[2].n;
    n++;
  };
  const crowd = () => ['p1', 'p2', 'p3', 'p4', 'p10'].filter((id) => id === my || r.chance(0.5)).map((id) => ({ id, name: NAMES[id], oi: r.pick([0, 1, 2, 3, -1]) }));
  await go({ do: 'room', players: crowd() });
  let now = 0;
  for (let i = 0; i < 120; i++) {
    const open = me.ops.map((o, k) => (o.done ? -1 : k)).filter((k) => k >= 0);
    const mics = me.asks.map((o, k) => (o.done ? -1 : k)).filter((k) => k >= 0);
    if (mics.length && r.chance(0.3)) {
      const k = r.pick(mics);
      me.asks[k].done = true;
      await go({ do: 'mic', i: k, ok: r.chance(0.8), breaks: r.chance(0.1) });
      continue;
    }
    if (open.length && r.chance(0.45)) {
      const k = r.chance(0.6) ? open[0] : r.pick(open);
      me.ops[k].done = true;
      const made = ['offer', 'answer'].includes(me.ops[k].what);
      await go({ do: 'op', i: k, ok: r.chance(0.85), ...(made ? { d: { type: me.ops[k].what, sdp: `v=0\r\n"${k}"` } } : {}) });
      continue;
    }
    const from = r.pick(['p1', 'p2', 'p3', 'p4', 'p10'].filter((x) => x !== my));
    const pc = me.pcs.length ? r.int(Math.max(0, me.pcs.length - 4), me.pcs.length - 1) : -1;
    const what = r.pick(['start', 'start', 'start', 'stop', 'sync', 'room', 'sound', 'heard', 'heard', 'heard', 'heard', 'heard', 'heard', 'heard', 'keys', 'keys', 'typing', 'mute', 'volume', 'track', 'track', 'address', 'address', 'state', 'state', 'look', 'look', 'look', 'look']);
    if (what === 'stop') { if (r.chance(0.3)) await go({ do: 'stop' }); }
    else if (what === 'room') { await go({ do: 'room', players: crowd() }); if (r.chance(0.8)) await go({ do: 'sync' }); }
    else if (what === 'sound') await go({ do: 'sound', on: r.chance(0.9) });
    else if (what === 'heard') {
      const ring = r.chance(0.75) && rings[from] ? rings[from] : r.pick(['old', undefined]);
      const data = r.pick([
        { kind: 'hello' }, { kind: 'radio', on: r.chance(0.6) }, { kind: 'radio', on: true }, { kind: 'sdp', sdp: { type: 'offer', sdp: 'theirs ' + i }, ...(r.chance(0.95) ? { n: (rings[from] = 'r' + i) } : {}) },
        { kind: 'sdp', sdp: { type: 'answer', sdp: 'back ' + i }, n: ring }, { kind: 'ice', c: { candidate: 'c' + i, sdpMid: '0', sdpMLineIndex: 0, usernameFragment: 'é' }, n: ring }, { kind: 'sdp' }, { kind: 'later', n: ring },
      ]); // prettier-ignore
      await go({ do: 'heard', from, data });
    } else if (what === 'keys') await go(r.pick([{ do: 'down', code: 'KeyN', repeat: false }, { do: 'down', code: 'KeyN', repeat: true }, { do: 'up', code: 'KeyN' }, { do: 'up', code: 'KeyM' }, { do: 'down', code: 'KeyM', repeat: false }, { do: 'blur' }]));
    else if (what === 'typing') await go({ do: 'typing', on: r.chance(0.3) });
    else if (what === 'mute') await go({ do: 'mute', id: from, on: r.chance(0.5) });
    else if (what === 'volume') await go({ do: 'volume', id: from, v: r.pick([0, 0.5, 1.7, 5, -1, 'lots']) });
    else if (what === 'track') { if (pc >= 0) await go({ do: 'track', n: pc, voice: 'voice ' + i }); }
    else if (what === 'address') { if (pc >= 0) await go({ do: 'address', n: pc, c: { candidate: 'mine ' + i, sdpMid: '0', sdpMLineIndex: 0, usernameFragment: 'x' } }); }
    else if (what === 'state') { if (pc >= 0) await go({ do: 'state', n: pc, state: r.pick(['connecting', 'connected', 'failed', 'disconnected']) }); }
    else if (what === 'look') {
      const o = () => ({ pos: { x: r() * 20, y: 0, z: r() * 20 }, alive: r.chance(0.9), ...(r.chance(0.3) ? { crouch: true } : {}) });
      const officers = r.chance(0.95) ? Array.from({ length: r.int(1, 4) }, o) : null;
      await go({ do: 'look', now: (now += 0.016), officers, me: 0 });
    } else await go({ do: what });
  } // prettier-ignore
  put('voice ' + seed, { my, supported, ice, name: NAMES[my], steps: p.steps }, p.out);
}
console.log(n + ' things happened');
