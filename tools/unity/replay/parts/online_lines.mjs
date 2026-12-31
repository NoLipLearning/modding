// What stands in for the browser under online play in Unity: bridge/line.ts (WebSocket), the alarms of bridge/web.ts and the links of
// bridge/voice.ts (RTCPeerConnection), on a host that only writes down what it is asked.
import process from 'node:process';
import { pinned, put } from '../kit.mjs';
import { dice, old } from './online/old.mjs';
pinned('unity/bridge/line.ts', 'unity/bridge/web.ts', 'unity/bridge/voice.ts');

let log = [];
const say = (...a) => log.push(JSON.parse(JSON.stringify(a.map((x) => x ?? null))));
let inbox = new Map();
let waited = 0;
let news = [];
let refuse = false;
let lines = 0;
globalThis.__RULES__ = '53f1d7';
globalThis.hosts = {
  net: {
    Open: (url) => (say('open', url), ++lines),
    Send: (id, text) => say('send', id, text),
    Close: (id, code, why) => say('close', id, code, why),
    Take(id) {
      const m = inbox.get(id)?.shift();
      waited = m?.waited ?? 0;
      return m?.text ?? null;
    },
    get Waited() { return waited; },
  },
  voice: {
    Open: (id, servers) => say('link', id, servers),
    ...Object.fromEntries(['Talk', 'Listen', 'Offer', 'Answer', 'Local', 'Remote', 'Close'].map((k) => [k, (...a) => say(k, ...a)])),
    Ice: (...a) => (say('Ice', ...a), !refuse),
    Take: () => news.shift() ?? null,
  },
}; // prettier-ignore
const { Line, ring, clock, RTCPeerConnection, voices } = await old('lines', `
  export { Line } from 'packages/unity/bridge/line.ts';
  export { ring } from 'packages/unity/bridge/web.ts';
  export { clock } from 'packages/unity/bridge/page.ts';
  export { RTCPeerConnection, voices } from 'packages/unity/bridge/voice.ts';`, { real: true }); // prettier-ignore
const { setTimeout, setInterval, clearTimeout } = globalThis;
globalThis.console.error = (e) => say('fault', e.message);
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); }; // prettier-ignore

// Ids go on from case to case in the old files, so it is one long evening.
const r = dice(4242);
const [steps, out] = [[], []];
const socks = [];
const pcs = [];
const alarms = [];
const doing = {
  dial(e) {
    const s = new Line(e.url);
    const n = socks.push(s) - 1;
    s.onopen = () => say('opened', n, clock.now);
    s.onmessage = (m) => {
      say('message', n, m.data, clock.now);
      if (m.data === 'break') throw Error('hearing it broke');
    };
    s.onclose = (c) => say('closed', n, c.code, clock.now);
  },
  send(e) {
    try {
      socks[e.n].send(e.text);
    } catch {
      say('too early');
    }
  },
  close: (e) => socks[e.n].close(),
  comes: (e) => (inbox.get(e.id) ?? inbox.set(e.id, []).get(e.id)).push(e),
  ring: (e) => ring(e.now),
  alarm(e) {
    const n = alarms.length;
    const f = () => {
      say('rang', n, clock.now);
      if (e.then === 'break') throw Error('alarm ' + n);
      if (e.then === 'stop') clearTimeout(alarms[e.other]);
      if (e.then === 'again') setTimeout(() => say('rang again', n), 0);
    };
    alarms.push((e.every ? setInterval : setTimeout)(f, e.ms));
  },
  quiet: (e) => clearTimeout(alarms[e.n]),
  link(e) {
    const pc = new RTCPeerConnection(e.ice);
    const n = pcs.push(pc) - 1;
    pc.onicecandidate = (x) => say('address', n, x.candidate);
    pc.ontrack = (x) => say('track', n, x.streams[0].line);
    if (e.mic) pc.addTrack();
    else pc.addTransceiver();
  },
  ask(e) {
    const pc = pcs[e.n];
    const tell = (p) => void p.then((d) => say('yes', e.n, e.what, d ?? null), (x) => say('no', e.n, e.what, x.message));
    if (e.what === 'offer') tell(pc.createOffer());
    if (e.what === 'answer') tell(pc.createAnswer());
    if (e.what === 'local') tell(pc.setLocalDescription(e.d));
    if (e.what === 'remote') tell(pc.setRemoteDescription(e.d));
    if (e.what === 'ice') {
      refuse = e.refuse;
      tell(pc.addIceCandidate(e.c));
    }
  },
  hangUp: (e) => pcs[e.n].close(),
  news: (e) => (news.push(JSON.stringify(e.news)), voices()),
}; // prettier-ignore
let now = 1;
let asked = 0;
const waits = [];
const step = async (e) => {
  log = [];
  doing[e.do](e);
  await settle();
  asked += log.filter((l) => ['Offer', 'Answer', 'Local', 'Remote'].includes(l[0])).length;
  for (const l of log) if (['Offer', 'Answer', 'Local', 'Remote'].includes(l[0])) waits.push([l[1], l[2]]);
  steps.push(e);
  out.push({ log, clock: clock.now, lines: socks.map((s) => s.readyState), links: pcs.map((p) => [p.connectionState, p.localDescription ? { ...p.localDescription } : null]) });
};
await step({ do: 'ring', now });
for (let i = 0; i < 2500; i++) {
  const what = r.pick(['ring', 'ring', 'ring', 'comes', 'comes', 'comes', 'send', 'close', 'dial', 'alarm', 'quiet', 'link', 'ask', 'ask', 'ask', 'news', 'news', 'news', 'news', 'hangUp']);
  const n = socks.length ? r.int(Math.max(0, socks.length - 3), socks.length - 1) : -1;
  const p = pcs.length ? r.int(Math.max(0, pcs.length - 3), pcs.length - 1) : -1;
  if (what === 'ring') await step({ do: 'ring', now: (now += r.pick([1 / 60, 1 / 60, 0.004, 1, 0])) });
  else if (what === 'dial' && (socks.length < 3 || r.chance(0.3)) && socks.length < 60) await step({ do: 'dial', url: r.pick(['ws://a/ws', 'ws://a/ws?x=1']) });
  else if (what === 'comes' && n >= 0) await step({ do: 'comes', id: n + 1, waited: r.pick([0, 12.5, 900]), text: r.pick(['o', 'o', 'o', 'mhello', 'm', 'mé 👮\n"x"', 'mbreak', ...(r.chance(0.3) ? ['c1006 it broke', 'c4001 another', 'c1000 '] : [])]) });
  else if (what === 'send' && n >= 0) await step({ do: 'send', n, text: 'line ' + i });
  else if (what === 'close' && n >= 0 && r.chance(0.2)) await step({ do: 'close', n });
  else if (what === 'alarm') await step({ do: 'alarm', ms: r.pick([0, -5, 3, 40, 1000]), every: r.chance(0.3), then: r.pick([null, 'break', 'stop', 'again']), other: r.int(0, Math.max(0, alarms.length - 1)) });
  else if (what === 'quiet' && alarms.length) await step({ do: 'quiet', n: r.int(Math.max(0, alarms.length - 5), alarms.length - 1) });
  else if (what === 'link' && pcs.length < 60) await step({ do: 'link', mic: r.chance(0.5), ice: { iceServers: [{ urls: 'stun:x' }, { urls: ['a', 'b'], username: 'é' }] } });
  else if (what === 'ask' && p >= 0) await step({ do: 'ask', n: p, what: r.pick(['offer', 'answer', 'local', 'remote', 'ice']), d: { type: r.pick(['offer', 'answer']), sdp: 'v=0\r\n' + i }, c: { candidate: 'candidate:' + i, sdpMid: r.pick(['0', null]), sdpMLineIndex: r.pick([0, 1, null]) }, refuse: r.chance(0.3) });
  else if (what === 'hangUp' && p >= 0 && r.chance(0.2)) await step({ do: 'hangUp', n: p });
  else if (what === 'news' && p >= 0) {
    const kind = r.pick(['ice', 'state', 'track', 'done', 'done', 'done']);
    const id = p + 1;
    if (kind === 'ice') await step({ do: 'news', news: { id, what: 'ice', more: { candidate: 'c' + i, sdpMid: '0', sdpMLineIndex: 0 } } });
    else if (kind === 'state') await step({ do: 'news', news: { id, what: 'state', more: r.pick(['connecting', 'connected', 'failed']) } });
    else if (kind === 'track') await step({ do: 'news', news: { id, what: 'track', more: null } });
    else if (waits.length) {
      const [link, ask] = waits.splice(r.int(0, waits.length - 1), 1)[0];
      await step({ do: 'news', news: r.chance(0.8) ? { id: link, what: 'yes', more: { ask, type: 'offer', sdp: 'made ' + i } } : { id: link, what: 'no', more: { ask, why: 'could not' } } });
    }
  }
}
put('one long evening', steps, out);
const seen = new Set(out.flatMap((o) => o.log.map((l) => l[0])));
globalThis.console.log('met: ' + [...seen].sort().join(' '));
process.exit(asked > 50 ? 0 : 1);
