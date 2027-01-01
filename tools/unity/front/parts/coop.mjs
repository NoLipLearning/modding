/**
 * The co-op screen: hosting, joining, the lobby, its rows and its mic test, whether the server is up, and hosting on this
 * network; then the pings, the connection box of the pause screen and the line in the picture. A computer that cannot run the
 * server itself comes first; then a second panel is put on the same page for one that can, and both hear every press.
 */
import { dice, old } from '../old.mjs';
import { play } from '../pressPlay.mjs';

const NAMES = ['Sam', 'Officer Long Name', '<b>Kim</b>', 'Zoë “Z” O’Neil', '', 'Bo'];
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export async function ask() {
  const all = await old({
    page: true,
    files: { panel: 'client/src/ui/coopPanel.ts', online: 'client/src/ui/coopOnline.ts', hud: 'client/src/ui/coopHud.ts', voice: 'client/src/ui/voiceUi.ts', lag: 'client/src/ui/lagPanel.ts', lan: 'client/src/net/lan.ts', coop: 'client/src/net/coop.ts', mic: 'unity/bridge/mic.ts' }, // prettier-ignore
    // The address of the online game is baked in when the page is built: here a step changes it.
    swap: { 'client/src/ui/coopOnline.ts': [['ONLINE_GAME: string = (import.meta.env.VITE_GAME_URL as string | undefined) ?? ""'.replace('""', "''"), "ONLINE_GAME: string = '';\nexport const setGame = (s: string) => void (ONLINE_GAME = s)"], ['export const ONLINE_GAME', 'export let ONLINE_GAME']] }, // prettier-ignore
  });
  const g = globalThis;
  const d = dice(77);
  const yes = (p) => d.next() < p;
  // The stand-in cannot call a frame off again; a browser can.
  const frame = g.requestAnimationFrame;
  const due = new Set();
  let frames = 0;
  g.requestAnimationFrame = (f) => {
    const id = ++frames;
    due.add(id);
    frame((t) => due.delete(id) && f(t));
    return id;
  };
  g.cancelAnimationFrame = (id) => due.delete(id);

  const say = (...a) => p.log.push(a.join(' '));
  const asked = [];
  g.fetch = (url, how) =>
    new Promise((done, fail) => {
      say('get', url);
      const one = { done, fail };
      asked.push(one);
      how.signal.addEventListener('abort', () => {
        const i = asked.indexOf(one);
        if (i >= 0) asked.splice(i, 1);
        fail(new Error('too late'));
      });
    });
  let level = null;
  const mic = { State: 'asking', Rate: 48000, Load() {}, Hear() {}, Said: () => null };
  mic.Open = () => say('mic open');
  mic.Close = () => say('mic close');
  mic.Read = (to) => {
    if (level === null) return 0;
    to.fill(level, 0, 1024);
    level = null;
    return 1024;
  };
  let lanAnswer = null;
  const server = {
    hostLan: () => (say('host lan'), new Promise((r) => (lanAnswer = r))),
    stopLan: () => say('stop lan'),
  };
  const coop = { status: 'idle', code: '', id: 'a', players: [], isHost: false, canStepIn: false, names: [], pingMs: 0, pings: {}, pingOf: (id) => coop.pings[id] }; // prettier-ignore
  const settings = { name: 'Eddie' };
  const [muted, volume] = [{}, {}];
  let found = false;
  const heard = { hordeFound: () => found, mute: (id, on) => (say('mute', id, on), (muted[id] = on)), muted: (id) => !!muted[id], setVolume: (id, v) => (say('volume', id, v), (volume[id] = v)), volume: (id) => volume[id] ?? 1, save: () => say('save', settings.name) }; // prettier-ignore
  for (const n of ['host', 'join', 'start', 'startShift', 'startRoam', 'startHorde', 'stepIn', 'leave']) heard[n] = (...a) => say(n, ...a, all.coop.serverUrl()); // prettier-ignore
  let panel;
  const box = g.document.createElement('div');
  const p = play(all, {
    watch: ['[data-screen="coop"]', '#coopNavNote', '#pauseLagBox', '#more'],
    own: {
      panel(lan) {
        if (lan) g.ciDesktop = server;
        panel = all.panel.bindCoopPanel(coop, settings, heard);
      },
      room(is, horde) {
        Object.assign(coop, is);
        found = horde;
        panel.refresh();
      },
      pings: (is) => void (coop.pings = is),
      status: (t) => panel.status(t),
      lan: (r) => lanAnswer?.(r),
      answer(how) {
        const one = asked.shift();
        if (how === 'fail') one?.fail(new Error('no'));
        else one?.done({ ok: how === 'ok' });
      },
      mic(state) {
        mic.State = state;
        all.mic.hearken();
      },
      hear(v) {
        level = v;
        all.mic.hearken();
        level = null;
      },
      game: (s) => all.online.setGame(s),
      online(url, every, tries) {
        const el = g.document.createElement('p');
        box.append(el);
        all.online.bindCoopOnline(el, { url: () => url, every, ...(tries ? { tries } : {}) });
      },
      health: (url) => say(all.online.healthUrl(url)),
      code: (text) => say(JSON.stringify(all.lan.readJoinCode(text))),
      encode: (ip, port) => say(all.lan.encodeLan({ ip, port }), all.lan.lanCode({ ip, port }, 'abcd')),
      word: (ms) => say(JSON.stringify(all.voice.pingWord(ms ?? undefined))),
      lag: (s) => all.lag.renderLagPanel(g.document.getElementById('pauseLagBox'), s),
      line: (c, v) => say(all.hud.coopHudText(c, { ...v, trouble: () => v.trouble })),
    },
  });
  g.hosts.mic = mic;
  box.id = 'more';
  g.document.body.append(box);

  const word = (n) => Array.from({ length: n }, () => d.pick([...LETTERS])).join('');
  const room = () => Array.from({ length: 4 }, () => d.pick([...'ABCDEFGHJKLMNPQRSTUVWXYZ'])).join('');
  const ip = () => Array.from({ length: 4 }, () => d.int(256)).join('.');
  const typed = () => {
    const net = all.lan.encodeLan({ ip: ip(), port: 8787 + d.int(4) });
    const code = d.pick([room(), room().toLowerCase(), `${net}${room()}`, ` ${net.slice(0, 4)}-${net.slice(4)}-${room()} `.toLowerCase(), word(11), word(4), word(d.int(13)), 'ab1d', '', 'Straße']); // prettier-ignore
    return code;
  };
  const people = () => Array.from({ length: d.int(6) }, (_, i) => ({ id: 'abcdef'[i], name: d.pick(NAMES) }));
  const someRoom = () => {
    const players = people();
    return { status: d.pick(['idle', 'connecting', 'lobby', 'lobby', 'playing', 'ended']), code: room(), id: d.pick(['a', 'b', 'c']), players, isHost: yes(0.5), canStepIn: yes(0.2), pings: Object.fromEntries(players.filter(() => yes(0.7)).map((q) => [q.id, d.next() * 320])) }; // prettier-ignore
  };
  async function round(n, patient) {
    for (let i = 0; i < n; i++) {
      const how = d.next();
      if (how < 0.12) await p.act('room', someRoom(), yes(0.5));
      else if (how < 0.35) await p.any(d, 'press', '[data-screen="coop"] button:not(#micTestBtn)');
      else if (how < 0.4)
        await p.any(d, 'press', d.pick(['#joinBtn', '#hostBtn', '#lanHostBtn', '#copyLink', '.mute']));
      else if (how < 0.46) await p.any(d, 'set', '#joinCode', typed());
      else if (how < 0.5)
        await p.any(
          d,
          'set',
          '#coopName',
          d.pick([...NAMES, 'a very very long name', '  ', 'fifteen chars..😀']),
        );
      else if (how < 0.54) await p.any(d, 'set', '.mateVol', String(d.int(21) * 10));
      else if (how < 0.57) {
        await p.act('focus', '#joinCode', 0);
        await p.act('key', d.pick(['Enter', 'KeyA']), d.pick(['Enter', 'a']), false);
      } else if (how < 0.64) {
        await p.any(d, 'press', '#micTestBtn');
        // Who presses again before there is an answer has the microphone twice; most people wait.
        if (patient || yes(0.5)) await p.act('mic', yes(0.8) ? 'on' : 'denied');
      } else if (how < 0.69) await p.act('mic', d.pick(['on', 'on', 'on', 'denied', 'none', 'asking']));
      else if (how < 0.75) await p.act('hear', d.pick([0, 0.01, 0.031, 0.05, 0.3, -0.6, 1]));
      else if (how < 0.8) await p.act('answer', d.pick(['ok', 'no', 'fail', 'fail']));
      else if (how < 0.83)
        await p.act('lan', d.pick([{ ok: true, ip: ip(), port: 8787 + d.int(5) }, { ok: false, why: 'the port is taken' }])); // prettier-ignore
      else if (how < 0.86) await p.act('hide', '[data-screen="coop"]', 0, yes(0.5));
      else if (how < 0.88) await p.act('pings', { a: d.next() * 300, b: d.next() * 300 });
      else if (how < 0.89) await p.act('status', d.pick(['The room is full.', '']));
      else if (how < 0.9) await p.act('deaf', yes(0.3));
      else await p.act('ring', d.pick([16, 16, 300, 1000, 5000, 16000]));
    }
  }
  await p.act('panel', false);
  await round(700, true);
  await p.act('game', 'https://play.example.com/');
  await round(150);
  await p.act('panel', true);
  await round(500);

  for (const url of ['ws://localhost:8787/ws', 'wss://a.b/ws', 'wss://a.b:99/ws/', 'ws://1.2.3.4', 'wss://a.b/x/ws?server=1', 'wss://a.b/wsx']) await p.act('health', url); // prettier-ignore
  for (const [every, tries] of [[700, 4], [5000, null], [300, 9], [5000, 18]]) await p.act('online', 'wss://a.b/ws', every, tries); // prettier-ignore
  for (let i = 0; i < 90; i++) {
    await p.act('answer', d.pick(['ok', 'no', 'no', 'no', 'fail', 'fail', 'fail']));
    await p.act('ring', d.pick([16, 700, 1000, 9000]));
    if (yes(0.3)) await p.any(d, 'press', '#more button');
  }
  for (let i = 0; i < 250; i++) await p.act('code', typed());
  for (let i = 0; i < 60; i++) await p.act('encode', d.pick([ip(), ip(), '1.2.3', '1.2.3.256', '1.2.3.x', '1.2.3.', '']), 8786 + d.int(6)); // prettier-ignore
  for (const ms of [null, 0, 0.5, 109.6, 110, 199.9, 200, 1234.5]) await p.act('word', ms);
  for (let i = 0; i < 40; i++)
    await p.act('lag', { ping: { last: 1, avg: d.int(300), min: d.int(100), max: d.int(900), jitter: d.int(40), samples: d.int(3) }, server: yes(0.7) ? { tickMs: Math.round(d.next() * 100) / 10, busy: d.next() * 1.4, skipped: d.int(3) } : null, resyncs: d.int(4), buffered: 0, grade: d.pick(['good', 'ok', 'bad', 'none']), verdict: d.pick(['All good.', '<i>Bad</i> line']) }); // prettier-ignore
  for (let i = 0; i < 80; i++)
    await p.act('line', { code: room(), names: people().map((q) => q.name), pingMs: d.next() * 300 }, { micState: d.pick(['off', 'asking', 'on', 'on', 'denied', 'unsupported']), selfMuted: yes(0.4), talking: yes(0.3), trouble: d.pick(['', '', 'Mic blocked']) }); // prettier-ignore
  return p.done();
}
