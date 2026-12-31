/* global localStorage, location, setTimeout, clearTimeout */
/**
 * For the parts that play with a whole menu: the old page with the old modules, and a list of things a player does there. After each of
 * them comes everything that is different: in the page, in what is kept, where the keyboard is, and who was called. UiPlay.cs does
 * the same with the new ones.
 *
 *   const p = await play({ seed, files, swap });
 *   p.own.go = (to) => menu.go(to);              what only this part can do; C#: play.Own["go"]
 *   await p.fresh('?dev', () => { bind... });    an empty page, a new start
 *   await p.act('go', 'calls');                  or `press`, `set`, `key`, `ring` and the others below
 *   return p.answer({ calls });                  for `ask`, with what the C# needs to know
 */
import { dice, drawing, old, pageData } from './old.mjs';

const FIRST = Date.UTC(2026, 11, 31, 10);
export async function play({ seed = 1, files, swap }) {
  const g = globalThis;
  const o = await old({ page: true, files, swap });
  const { dom, web, canvas, css } = o;
  const { root, body } = dom;
  const page = pageData();
  const d = dice(seed);
  let heard = [];
  const hear = (...a) => void heard.push(a);

  // ---- The world round it, the same on both sides ----
  let now = 0;
  let day = 0;
  let chance = dice(7);
  const RealDate = Date;
  g.Date = class extends RealDate {
    constructor(...a) {
      super(...(a.length ? a : [g.Date.now()]));
    }
    static now = () => FIRST + day * 86400000 + Math.floor(now);
  };
  Math.random = () => chance.next();
  Object.defineProperty(g, 'performance', {
    value: { now: () => canvas.clock.now * 1000 },
    configurable: true,
  });
  console.error = () => hear('fault');
  const host = {
    Rolls: true,
    Copy: (text) => {
      hear('copy', text);
      if (host.full) throw new Error('no clipboard');
    },
    Paste: () => '',
    Save: (name, text) => (hear('save', name, text), true),
    Keep: () => true,
    Pick: () => hear('pick'),
    Still: (_, file) => (hear('still', file), file.length % 4 ? `${100 + file.length} 60` : ''),
    Dots: (_, all) => {
      let sum = 0;
      for (const b of all) sum = (Math.imul(sum, 31) + b) >>> 0;
      hear('dots', all.length, sum);
    },
    Films: (all) => hear('films', all),
  };
  g.hosts = { menu: host };
  // Somewhere for everything: this is about the menus, not about the layout. What is hidden has no place.
  dom.page.lay = () => {
    dom.page.turn++;
    dom.page.stale = false;
    let i = 0;
    const put = (e, away) => {
      away ||= e.hidden;
      i++;
      if (!away)
        e.box = { x: (i * 37) % 1500, y: ((i * 53) % 1100) - 150, w: 40 + (i % 97), h: 20 + (i % 31) };
      for (const c of e.children) put(c, away);
    };
    put(root, false);
  };
  // To start over: who listens to the window, who watches, and what still rings.
  const ends = [];
  let world = 0;
  const frame = g.requestAnimationFrame;
  g.requestAnimationFrame = (f) => {
    const mine = world;
    return frame((t) => (mine === world ? f(t) : undefined));
  };
  for (const to of [g, g.document]) {
    const on = to.addEventListener;
    to.addEventListener = (type, f) => {
      on(type, f);
      ends.push(() => to.removeEventListener(type, f));
    };
  }
  for (const n of ['IntersectionObserver', 'ResizeObserver'])
    g[n] = class extends g[n] {
      constructor(f) {
        super(f);
        ends.push(() => this.disconnect());
      }
    };

  // ---- What is there ----
  const by = (a, b) => (a[0] < b[0] ? -1 : 1);
  const mine = (e) => {
    const art = e.canvas && e.tag !== 'img';
    let s = e.tag;
    for (const [k, v] of e.attrs) if (k !== 'style') s += `\u0001${k}=${v}`;
    for (const [k, v] of e.own) s += `\u0002${k}=${v}`;
    if (/^(input|select|textarea)$/.test(e.tag)) s += `\u0003${e.value}${e.checked}`;
    if (art) s += `\u0004${e.canvas.orders.join()}`;
    if (e.tag === 'video') s += `\u0005${e.roll}${e.playing}${e.loop}${e.muted}${e.preload}`;
    return `${s}\u0006${e.tabIndex},${e.scrollTop}`;
  };
  const look = (n) =>
    n.tag === undefined ? { s: n.textContent } : { s: mine(n), tag: n.tag, in: n.childNodes.map(look) };
  const says = (e) => {
    const all = {
      tag: e.tag,
      a: Object.fromEntries([...e.attrs].filter(([k]) => k !== 'style').sort(by)),
      own: Object.fromEntries([...e.own].sort(by)),
    };
    if (/^(input|select|textarea)$/.test(e.tag)) Object.assign(all, { value: e.value, checked: e.checked });
    if (e.canvas && e.tag !== 'img') {
      // The number of a canvas and of a picture on it are nobody's business.
      all.drawing = drawing(e.canvas, canvas.ORDERS);
      if (all.drawing.at(-1)?.[0] === 'putImageData')
        all.drawing = [['dots', ...all.drawing.at(-1).slice(2)]];
    }
    if (e.tag === 'video') all.film = [e.roll, e.playing, e.loop, e.muted, e.preload];
    if (e.tabIndex) all.tab = e.tabIndex;
    if (e.scrollTop) all.scroll = e.scrollTop;
    return all;
  };
  const whole = (n) => (n.tag === undefined ? n.textContent : { ...says(n), in: n.childNodes.map(whole) });
  let was = look(root);
  function changes() {
    const is = look(root);
    const out = [];
    const walk = (a, b, n, at) => {
      if (a.tag === undefined) return void (a.s === b.s || out.push([at, b.s]));
      const other = a.in.length !== b.in.length || a.in.some((x, i) => x.tag !== b.in[i].tag);
      if (other) return void out.push([at, whole(n)]);
      if (a.s !== b.s) out.push([at, says(n)]);
      b.in.forEach((x, i) => walk(a.in[i], x, n.childNodes[i], `${at}/${i}`));
    };
    walk(was, is, root, '');
    was = is;
    return out;
  }
  let kept = {};
  function keeps() {
    const is = localStorage.all();
    const out = [...new Set([...Object.keys(kept), ...Object.keys(is)])].sort().filter((k) => kept[k] !== is[k]).map((k) => [k, is[k] ?? null]); // prettier-ignore
    kept = is;
    return out;
  }
  const settle = async () => {
    for (let i = 0; i < 24; i++) await null;
  };

  // ---- What a player does ----
  const all = (e = root, to = []) => {
    for (const c of e.childNodes) {
      if (c.tag === undefined) continue;
      to.push(c);
      all(c, to);
    }
    return to;
  };
  const send = (e, ...types) => types.forEach((t) => e.tell(t));
  const acts = {
    press: (i) => all()[i].press(),
    set: (i, v) => {
      const e = all()[i];
      e.value = v;
      send(e, 'input', 'change');
    },
    focus: (i) => all()[i].focus(),
    blur: () => dom.page.focus?.blur(),
    scroll: (i, y) => void (all()[i].scrollTop = y),
    key: (key, code, shiftKey, ctrlKey, repeat) =>
      (dom.page.focus ?? body).tell('keydown', { key, code, shiftKey, ctrlKey, repeat }),
    over: (i, from) => all()[i].tell('mouseover', { relatedTarget: from < 0 ? null : all()[from] }),
    ring: (ms) => {
      now += ms;
      web.ring(now / 1000);
    },
    day: (n) => void (day += n),
    size: (w, h) => {
      [css.view.w, css.view.h, g.innerWidth, g.innerHeight] = [w, h, w, h];
      dom.send('resize');
    },
    laid: () => {
      if (dom.page.stale) dom.page.lay();
      dom.sizes();
    },
    rolls: (on) => void (host.Rolls = on),
    full: (on) => void (host.full = on),
    films: () => dom.tellFilms(),
    film: (roll, what) => dom.film(roll, what),
    picked: (text) => dom.picked(text),
    keep: (k, v) => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v)),
  };
  const steps = [];
  const want = [];
  const p = {
    ...o,
    d,
    hear,
    host,
    own: {},
    /** What was kept before this step. */
    had: () => kept,
    /** What the modules say of themselves after every step. */
    state: () => null,
    all: () => all(),
    async act(name, ...args) {
      steps.push([name, ...args]);
      let back;
      try {
        back = (p.own[name] ?? acts[name])(...args);
      } catch (e) {
        if (process.env.LOUD) console.log(name, args, e);
        hear('fault');
      }
      await settle();
      const at = dom.page.focus ? all().indexOf(dom.page.focus) : -1;
      const one = { page: changes(), heard, kept: keeps(), at, state: p.state() };
      if (p.own[name]) one.back = back ?? null;
      want.push(one);
      heard = [];
    },
    async fresh(search, bind, ...args) {
      for (const f of ends.splice(0)) f();
      const last = setTimeout(() => {}, 0);
      for (let i = 1; i <= last; i++) clearTimeout(i);
      world++;
      web.ring(now / 1000);
      await settle();
      dom.page.focus = null;
      for (const f of [...dom.Film.all]) dom.Film.all.delete(f);
      [day, chance, host.Rolls, host.full] = [0, dice(7), true, false];
      localStorage.clear();
      root.style.cssText = '';
      root.removeAttribute('data-short');
      body.replaceChildren(...page.html.map(dom.make));
      location.search = search;
      dom.tellFilms();
      heard = [];
      p.own.fresh = (_, ...a) => bind(...a);
      await p.act('fresh', search, ...args);
    },
    /** Somebody at the mouse and the keys: a field or a button that shows (mostly), or a key. `among`: only these. */
    async touch(among = 'button, input, select, textarea, label, a, summary') {
      const list = all();
      const fit = list.filter((e) => e.matches(among) && !e.disabled);
      const open = fit.filter((e) => !e.closest('[hidden]'));
      const e = d.pick(open.length && d.next() < 0.9 ? open : fit);
      if (!e) return;
      const i = list.indexOf(e);
      if (e.tag === 'select') {
        const can = e.options.filter((x) => !x.disabled);
        if (can.length) return p.act('set', i, d.pick(can).value);
      }
      if (e.tag === 'input' && e.type === 'range') {
        const [min, max, by] = [Number(e.min || 0), Number(e.max || 100), Number(e.step || 1)];
        return p.act('set', i, String(min + by * d.int(Math.round((max - min) / by) + 1)));
      }
      if (e.types || (e.tag === 'input' && e.type === 'number'))
        return p.act('set', i, d.pick(e.type === 'number' ? ['', '0', '80', '1399.7', '-5', '1e9', 'x', '700'] : ['', ' ', 'The dog drove off.\n', 'bug?'])); // prettier-ignore
      return p.act('press', i);
    },
    key(...more) {
      const [key, code] = d.pick([['Escape', 'Escape'], ['Tab', 'Tab'], ['Tab', 'Tab'], ['Tab', 'Tab'], ['`', 'Backquote'], ['ArrowDown', 'ArrowDown'], ['ArrowUp', 'ArrowUp'], ['ArrowLeft', 'ArrowLeft'], ['ArrowRight', 'ArrowRight'], ['d', 'KeyD'], ['p', 'KeyP'], ['1', 'Digit1'], [' ', 'Space'], ...more]); // prettier-ignore
      return p.act('key', key, code, d.next() < 0.4, d.next() < 0.3, d.next() < 0.1);
    },
    hover() {
      const n = all().length;
      return p.act('over', d.int(n), d.next() < 0.2 ? -1 : d.int(n));
    },
    answer: (data = {}) => ({
      text: JSON.stringify({ page, data, steps, first: FIRST }),
      want: JSON.parse(JSON.stringify(want)),
    }),
  };
  return p;
}
/** The text of a save somebody could have. `calls`: the ids of calls with endings, as `{ id, ends }`; `secrets`: ids. */
export function someSave(d, { calls = [], secrets = [], mods = [] } = {}) {
  const yes = (p) => d.next() < p;
  const some = (l, n) => Array.from({ length: n }, () => d.pick(l));
  const G = ['S', 'A', 'B', 'C', 'D', 'F'];
  const n = () => d.pick([0, d.int(9), d.int(4000)]);
  const days = Array.from({ length: d.int(14) }, (_, i) => new Date(FIRST - i * 86400000).toISOString().slice(0, 10)).filter(() => yes(0.7)); // prettier-ignore
  if (yes(0.1)) days.push('2026-02-28', '2026-02-30');
  const [good, bad] = d.pick([[0, 0], [n(), 0], [4, 2], [6, 2], [3, 2], [2, 2], [3, 9], [3, 4], [1, 5], [0, n()]]); // prettier-ignore
  return JSON.stringify({
    version: 3,
    career: { calls: n(), shifts: n(), arrests: n(), shotsFired: n(), hits: n(), unjustifiedShots: n(), suspectsKilled: n(), officersDown: n(), days: d.pick([0, 1, 12]), xp: d.pick([0, 79, 80, 500, 1399, 6500, d.int(8000), 1e6]) }, // prettier-ignore
    daily: days.map((date) => ({ date, mods: some(mods, 2), score: d.pick([0, 84.5, d.int(101)]), grades: some(G, d.int(11)), calls: 3, done: yes(0.7), at: 1, practice: d.int(3), practiceBest: d.int(100) })), // prettier-ignore
    campaign: {
      progress: { townSecrets: secrets.filter(() => yes(0.4)), ...Object.fromEntries(calls.filter(() => yes(0.6)).map((c) => [c.id, { grade: d.pick(G), score: d.int(101), endings: c.ends.filter(() => yes(0.5)), plays: 1 + d.int(9) }])) }, // prettier-ignore
      flags: { devAllCases: yes(0.2) },
    },
    personnel: { commendations: good, complaints: bad, log: some([{ kind: 'commendation', text: 'Nobody was shot.', at: 1, incidentId: 'x' }, { kind: 'complaint', text: 'Ate the evidence & "liked" it.', at: 2, incidentId: 'y' }], d.int(9)) }, // prettier-ignore
    cosmetics: {
      uniform: d.pick(['navy', 'powder', 'gold', 'nobody']),
      livery: d.pick(['classic', 'retro', 'unmarked']),
    },
  });
}
