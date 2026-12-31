// Runs the old online play in Node with everything around it stood in for: the page (clock, alarms, WebSocket, storage, dice) is
// `globalThis.__page`, and every question to the rules goes through `globalThis.__rec`, which writes down what was asked and
// what the rules answered. The C# side gets the same answers (parts/online_kit.cs).
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';

export const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const pkg = (p) => root + 'packages/' + p;

/** What stands between online play and the rules: names as in the rules, each call written down. */
const RULES = `
import * as W from ${JSON.stringify(pkg('sim/src/world.ts'))};
import * as S from ${JSON.stringify(pkg('sim/src/shift.ts'))};
import * as SS from ${JSON.stringify(pkg('sim/src/shiftSnapshot.ts'))};
import * as Sn from ${JSON.stringify(pkg('sim/src/snapshot.ts'))};
import { fpvFlying as fpv } from ${JSON.stringify(pkg('sim/src/fpv.ts'))};
import { lineOfSight as see } from ${JSON.stringify(pkg('sim/src/raycast.ts'))};
export * from ${JSON.stringify(pkg('sim/src/net.ts'))};
const fake = () => globalThis.__fake;
const ask = (...a) => globalThis.__rec.ask(...a);
const id = (x) => globalThis.__rec.id(x);
const world = (w) => globalThis.__rec.world(w);
const shift = (s) => globalThis.__rec.shift(s, shiftWorld(s));
const print = (x) => globalThis.__rec.print(x);
export const shiftWorld = (s) => S.shiftWorld(s);
export const restore = (l, i, snap) => ask(['restore', l.id, i.id, print(snap)], () => (fake()?.restore ?? Sn.restore)(l, i, snap), world);
export const restoreShift = (l, all, snap) => ask(['restoreShift', l.id, print(snap)], () => (fake()?.restoreShift ?? SS.restoreShift)(l, all, snap), shift);
export const addOfficer = (w, n) => ask(['addOfficer', id(w), n], () => (fake()?.addOfficer ?? W.addOfficer)(w, n));
export const setOfficerAway = (w, i, on) => ask(['away', id(w), i, on], () => (fake()?.setOfficerAway ?? W.setOfficerAway)(w, i, on));
export const stepAll = (w, inputs) => ask(['step', id(w), inputs], () => (fake()?.stepAll ?? W.stepAll)(w, inputs), () => world(w));
export const stateHash = (w) => ask(['hash', id(w)], () => (fake()?.stateHash ?? W.stateHash)(w), (h) => h);
export const addShiftOfficer = (s, n) => ask(['addShiftOfficer', id(s), n], () => (fake()?.addShiftOfficer ?? SS.addShiftOfficer)(s, n));
export const setShiftOfficerAway = (s, i, on) => ask(['shiftAway', id(s), i, on], () => (fake()?.setShiftOfficerAway ?? SS.setShiftOfficerAway)(s, i, on));
export const stepShift = (s, inputs) => ask(['stepShift', id(s), inputs], () => (fake()?.stepShift ?? S.stepShift)(s, inputs), () => shift(s));
export const shiftHash = (s) => ask(['shiftHash', id(s)], () => (fake()?.shiftHash ?? SS.shiftHash)(s), (h) => h);
export const viewAs = (w, i) => ask(['view', id(w), i], () => W.viewAs(w, i));
export const fpvFlying = (w) => ask(['fpv', id(w)], () => !!(fake()?.fpvFlying ?? fpv)(w), (x) => x);
export const predictOfficer = (w, i, inputs) => ask(['predict', id(w), i, inputs], () => (fake()?.predictOfficer ?? W.predictOfficer)(w, i, inputs), (o) => ({ x: o.pos.x, z: o.pos.z }));
export const lineOfSight = (w, a, b) => ask(['see', id(w), a, b], () => (fake()?.lineOfSight ?? see)(w, a, b), (x) => x);
`;
const CONTENT = `
export const CATALOG = { get incidents() { return globalThis.__content.catalog.incidents; }, get levels() { return globalThis.__content.catalog.levels; } };
export const ALL_REAL = { *[Symbol.iterator]() { yield* globalThis.__content.real; } };
`;
const SFX = `
const s = () => globalThis.__sfx;
export const addMicToClip = (...a) => s().addMicToClip(...a);
export const audioGraph = () => s().audioGraph();
export const friendGraph = () => s().friendGraph();
export const sfx = { squelch: (on) => s().squelch(on) };
`;

/** Bundles `entry` (a little TypeScript with paths from packages/) out of this worktree and loads it. `plugins`: extra ones, first. */
export async function old(name, entry, { plugins = [], env = {}, real = false, also = [] } = {}) {
  const stand = {
    name: 'stand',
    setup(b) {
      const at = (path) => ({ path, namespace: 'stand' });
      b.onResolve({ filter: /^@ci\/sim$/ }, (a) =>
        !real && /client\/src\/net\/\w+\.ts$/.test(a.importer) ? at('rules') : { path: pkg('sim/src/index.ts') },
      );
      b.onResolve({ filter: /^\.\/(world|shift|shiftSnapshot)$/ }, (a) => (!real && a.importer.endsWith('/sim/src/net.ts') ? at('rules') : null));
      b.onResolve({ filter: /^@ci\/(shared|director|server|client)$/ }, (a) => ({ path: pkg(a.path.slice(4) + '/src/index.ts') }));
      b.onResolve({ filter: /^\.\.\/content$/ }, (a) => (a.importer.endsWith('/net/coop.ts') ? at('content') : null));
      b.onResolve({ filter: /^\.\.\/audio\/sfx$/ }, (a) => (a.importer.endsWith('/net/voice.ts') ? at('sfx') : null));
      b.onLoad({ filter: /.*/, namespace: 'stand' }, (a) => ({
        contents: { rules: RULES, content: CONTENT, sfx: SFX }[a.path],
        resolveDir: root,
      }));
    },
  };
  mkdirSync(root + 'artifact/replay', { recursive: true });
  const outfile = `${root}artifact/replay/old-${name}.mjs`;
  const page = (...names) => Object.fromEntries(names.map((n) => [n, '__page.' + (n === 'Date.now' ? 'today' : n.replace(/^.*\./, ''))]));
  await build({
    stdin: { contents: entry.replaceAll('packages/', root + 'packages/'), loader: 'ts', resolveDir: root },
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    logLevel: 'error',
    plugins: [...plugins, stand],
    define: {
      ...(real ? {} : page('setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance.now', 'Date.now', 'WebSocket', 'crypto.getRandomValues', 'globalThis.sessionStorage', 'globalThis.localStorage', ...also)),
      'import.meta.env': '__env',
    },
    banner: { js: `const __env = ${JSON.stringify(env)};` },
  });
  return import(pathToFileURL(outfile).href + '?' + createHash('sha1').update(name + Math.random()).digest('hex'));
}

/** Same dice every time. */
export function dice(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.pick = (all) => all[Math.floor(next() * all.length)];
  next.chance = (p) => next() < p;
  next.int = (a, b) => a + Math.floor(next() * (b - a + 1));
  return next;
}

/** Everything a text says, in one number (FNV-1a over its letters), and how long it is. */
export function print(x) {
  const s = JSON.stringify(x);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return `${s.length} ${h >>> 0}`;
}

const copy = (x) => (x === undefined ? null : JSON.parse(JSON.stringify(x)));

/** One player's game: what online play asked and was told, and a page of its own. */
export class Player {
  log = [];
  answers = [];
  steps = [];
  out = [];
  ids = new WeakMap();
  counts = {};
  print = print;
  constructor(random) {
    this.random = random;
    const say = (...a) => this.log.push(copy(a));
    this.say = say;
    const ask = (...a) => this.ask(...a);
    const dialled = (sock) => this.dialled?.(sock);
    const store = (name) => {
      const all = new Map();
      return {
        all,
        broken: false,
        getItem(k) {
          say('get', name, k);
          if (this.broken) throw Error('no storage');
          return all.get(k) ?? null;
        },
        setItem(k, v) {
          say('set', name, k, v);
          if (this.broken) throw Error('full');
          all.set(k, v);
        },
        removeItem(k) {
          say('remove', name, k);
          if (this.broken) throw Error('no storage');
          all.delete(k);
        },
      };
    };
    const timers = new Map();
    let ids = 0;
    const wait = (f, ms, again) => {
      const every = Math.max(again ? 4 : 0, ms);
      timers.set(++ids, { at: page.seconds * 1000 + every, f, every: again ? every : -1 });
      say(again ? 'every' : 'after', ms, ids);
      return ids;
    };
    const stop = (id) => {
      say('clear', id);
      timers.delete(id);
    };
    const page = (this.page = {
      seconds: 0,
      date: 1767225600000,
      sessionStorage: store('session'),
      localStorage: store('local'),
      setTimeout: (f, ms) => wait(f, ms, false),
      setInterval: (f, ms) => wait(f, ms, true),
      clearTimeout: stop,
      clearInterval: stop,
      now: () => page.seconds * 1000,
      today: () => page.date + Math.floor(page.seconds * 1000),
      getRandomValues(to) {
        ask(['dice', to.length], () => to.forEach((_, i) => (to[i] = random.int(0, 255))), () => [...to]);
        return to;
      },
      sockets: [],
      WebSocket: class {
        static OPEN = 1;
        readyState = 0;
        constructor(url) {
          this.n = page.sockets.push(this) - 1;
          say('dial', url);
          dialled(this);
        }
        send(text) {
          say('send', this.n, text);
          this.up?.(text);
        }
        close() {
          say('hang up', this.n);
          this.readyState = 2;
          this.hung?.();
        }
      },
      forget: () => (timers.clear(), (ids = 0)),
      ring(now) {
        page.seconds = now;
        const ms = now * 1000;
        for (const [id, a] of [...timers].filter(([, a]) => a.at <= ms).sort((a, b) => a[1].at - b[1].at)) {
          if (timers.get(id) !== a) continue;
          if (a.every < 0) timers.delete(id);
          else a.at = Math.max(a.at + a.every, ms);
          a.f();
        }
      },
    });
  }
  /** A name for an object that both sides use: w1, w2 for worlds, s for shifts, f for films, r for recordings. */
  id(x, kind) {
    if (!x) return null;
    if (!this.ids.has(x)) {
      kind ??= x.patrol || x.calls ? 's' : 'w';
      this.ids.set(x, kind + (this.counts[kind] = (this.counts[kind] ?? 0) + 1));
    }
    return this.ids.get(x);
  }
  world(w) {
    return {
      id: this.id(w, 'w'), incident: w.incident.id, patrol: !!w.opts.patrol, seed: w.seed, t: w.t, events: w.events.length,
      film: this.id(w.frames, 'f'), filmT: w.frames.at(-1)?.t ?? null, seated: w.officers.map((o) => !!o.seated),
    }; // prettier-ignore
  }
  shift(s, w) {
    return {
      id: this.id(s, 's'), world: this.world(w), call: s.call ? this.world(s.call) : null,
      calls: s.calls.map((c) => ({ incident: c.incidentId, offered: c.offeredAt, rec: this.id(c.recording, 'r') })),
    }; // prettier-ignore
  }
  ask(what, run, fact = () => null) {
    this.log.push(copy(what));
    let r;
    try {
      r = run();
    } catch (e) {
      this.answers.push({ throws: e.message });
      throw e;
    }
    this.answers.push(copy(fact(r)));
    return r;
  }
  /** The same for code that waits for something: until nothing moves any more. */
  async stepSoon(ev, run, state) {
    [this.log, this.answers] = [[], []];
    globalThis.__rec = this;
    globalThis.__page = this.page;
    run();
    for (let i = 0; i < 20; i++) await Promise.resolve();
    this.steps.push({ ...ev, answers: this.answers });
    this.out.push({ log: this.log, state: copy(state()) });
  }
  /** One thing that happens to this player. `run` does it to the old code; `state` is what can be seen of it afterwards, and only written when it changed. */
  step(ev, run, state) {
    [this.log, this.answers] = [[], []];
    globalThis.__rec = this;
    globalThis.__page = this.page;
    let back;
    try {
      back = copy(run());
    } catch (e) {
      back = 'threw ' + e.message;
    }
    const now = JSON.stringify(state());
    this.steps.push({ ...ev, answers: this.answers });
    this.out.push({ log: this.log, back, state: now === this.was ? 'same' : JSON.parse(now) });
    this.was = now;
    return back;
  }
}

/** For whoever asks before anybody plays: the server's rooms, and files while they load. */
globalThis.__page ??= { now: () => 0, today: () => 0 };
