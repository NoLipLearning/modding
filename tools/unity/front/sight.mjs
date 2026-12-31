/**
 * What a player sees and does, for the parts `layout*` and `window*`: the old page and window go through a list of steps, and
 * after each one everything there is to see is written down. The C# (Sight.cs) goes through the same steps.
 *
 * It is millions of numbers, so only a sum of each step goes over, made from every bit of them; of the first step that
 * differs the C# gives everything, and the check says where.
 */
import { dice, old, pageData } from './old.mjs';

const { imul } = Math;
const bits = new DataView(new ArrayBuffer(8));
/** A sum of a list of numbers and words. C#: `Sight.Sum`. */
function sum(all) {
  let [a, b] = [0x811c9dc5 | 0, 0x1234567];
  const add = (n) => {
    a = imul(a ^ n, 0x01000193);
    b = imul((b << 7) | (b >>> 25), 0x5bd1e995) ^ n;
  };
  for (const v of all) {
    if (typeof v === 'number') {
      bits.setFloat64(0, v === 0 ? 0 : v);
      if (v !== v) add(1);
      else (add(bits.getInt32(0)), add(bits.getInt32(4)));
    } else {
      add(v.length);
      for (let i = 0; i < v.length; i++) add(v.charCodeAt(i));
    }
  }
  return `${a} ${b}`;
}
/** How wide a text is: every letter has a width of its own, and some stand closer together. C#: `Sight.Wide`. */
function wideOf(font, text) {
  const px = Number(/([\d.]+)px/.exec(font)[1]);
  let k = 0;
  for (let i = 0; i < font.length; i++) k = (k + font.charCodeAt(i)) % 97;
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    w += (((c * 31 + k) % 41) + 9) / 50;
    if (i && (text.charCodeAt(i - 1) * c) % 11 === 0) w -= 0.03;
  }
  return w * px;
}

// ---- Something for the empty places of the page ----
const TEXT = ['Unit 4, the 4-letter word is "stop"', 'Officer Biscuit', '12:07 and 1,904 points', 'A raccoon has the evidence. It is not giving it back, and it has asked for a lawyer', 'OK', 'Straße ﬁne', '  two  \n words ']; // prettier-ignore
/** Elements for every selector of the game's style sheet, in the place it speaks of, or on a panel of their own. */
function furniture(page) {
  const d = dice(11);
  const tree = () => ({ kids: new Map() });
  const [places, loose] = [new Map(), tree()];
  for (const [sel] of page.sheets.slice(1).flat()) {
    if (sel.startsWith('@')) continue;
    for (const one of sel.replace(/\([^()]*\)/g, '').split(',')) {
      let at = loose;
      for (const bit of one.trim().split(/[\s>+~]+/)) {
        if (/^(html|body|:root)?$/.test(bit)) continue;
        const id = /#([\w-]+)/.exec(bit)?.[1];
        if (id) {
          at = places.get(id) ?? places.set(id, tree()).get(id);
          continue;
        }
        const name = bit.replace(/:[^[.]*/g, '') || 'p';
        at = at.kids.get(name) ?? at.kids.set(name, tree()).get(name);
      }
    }
  }
  const text = () => d.pick(TEXT);
  const make = (name, t, deep) => {
    const attrs = Object.fromEntries([...name.matchAll(/\[([\w-]+)(?:[\^$*]?=['"]?([^\]'"]*)['"]?)?\]/g)].map(([, k, v]) => [k, v ?? ''])); // prettier-ignore
    const plain = name.replace(/\[[^\]]*\]/g, '');
    const cls = [...plain.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
    if (cls.length) attrs.class = cls.join(' ');
    delete attrs.hidden;
    let tag = /^[\w-]+/.exec(plain)?.[0] ?? d.pick(['div', 'div', 'span', 'button', 'p']);
    const kids = [];
    if (tag === 'img') attrs.src = `${d.int(5) + 1}.webp`;
    if (tag === 'video') attrs.src = 'film.webm';
    if (tag === 'canvas') Object.assign(attrs, { width: '200', height: '90' });
    if (tag === 'input') Object.assign(attrs, { type: attrs.type ?? d.pick(['text', 'range', 'checkbox', 'radio']), placeholder: text() });
    if (tag === 'textarea') attrs.placeholder = text();
    if (tag === 'svg') {
      attrs.viewBox = '0 0 40 30';
      kids.push(['path', { d: 'M1 2L30 4.5Q3 4 5 6C1 2 3 4 5 6Z', ...(d.int(2) ? { style: 'fill: none; stroke: #123; stroke-width: 2.5; stroke-linecap: round; filter: drop-shadow(0 1px 2px #000)' } : { style: 'fill: #a00' }) }, []]); // prettier-ignore
    } else if (tag === 'select') kids.push(['optgroup', { label: 'One' }, [['option', {}, ['Alpha']], ['option', { disabled: '' }, ['Bravo']]]], ['option', { value: 'c' }, [text()]]); // prettier-ignore
    else if (!['img', 'video', 'canvas', 'input', 'textarea'].includes(tag)) {
      if (!t.kids.size || d.int(3) === 0) kids.push(text());
      if (deep < 6)
        for (const [n, k] of t.kids) for (let i = d.int(3) ? 1 : 2; i--; ) kids.push(' ', make(n, k, deep + 1)); // prettier-ignore
      if (d.int(4) === 0) kids.push(['b', {}, [text()]], ' ', ['em', {}, [text()]]);
    }
    return [tag, attrs, kids];
  };
  const inside = [...places].map(([id, t]) => [id, [...t.kids].map(([n, k]) => make(n, k, 0))]).filter(([, k]) => k.length); // prettier-ignore
  const all = [...loose.kids].map(([n, k]) => make(n, k, 0));
  const panels = [];
  for (let i = 0; i < all.length; i += 14)
    panels.push(['div', { class: `overlay ${i % 28 ? '' : 'menu'}`, 'data-extra': String(i), hidden: '' }, [['div', { class: i % 3 ? 'card' : 'card narrow' }, [['div', { class: 'card-inner' }, all.slice(i, i + 14)]]]]]); // prettier-ignore
  return { inside, panels };
}

/** The old page and window, with everything they say written down. */
export async function sight(seed) {
  const said = [];
  const words = [];
  const ids = new Map();
  const id = (n) => ids.get(n) ?? ids.set(n, ids.size + 1).get(n);
  let ORDERS;
  const WORDS = new Set(['fillStyle', 'strokeStyle', 'lineCap', 'lineJoin', 'shadowColor', 'globalCompositeOperation', 'font', 'textAlign', 'textBaseline', 'filter', 'fillText', 'strokeText']); // prettier-ignore
  const orders = (all, list) => {
    for (let i = 0; i < all.length; ) {
      const [name, n] = [ORDERS[all[i]], all[i + 1]];
      const a = Array.from(all.slice(i + 2, (i += 2 + n)));
      if (a[0] < 0 && /^(fill|stroke)Style$/.test(name)) for (let k = 2 - a[0]; k < n; k += 2) a[k] = list[a[k]];
      else if (WORDS.has(name)) a[0] = list[a[0]];
      else if (name === 'drawImage' && a[0] > 0) a[0] = id(a[0]);
      else if (name === 'putImageData' && a[0] < 0) a[0] = -id(-a[0]);
      said.push(name, ...a);
    }
  };
  const menu = {
    Paper: seed % 2 ? 'Georgia' : 'Times',
    Rolls: true,
    Wide: wideOf,
    Still: (_, file) => (file[0] === '5' ? '' : `${file[0]}20 ${7 - file[0]}5`),
    Copy() {},
    Paste: () => 'pasted\ttext',
    Films() {},
    Picture(all, more, fresh) {
      if (fresh) words.length = 0;
      if (more) words.push(...more.split('\u0001'));
      said.push('picture', String(fresh));
      orders(all, words);
    },
    Under: (n, all, list) => (said.push('under', id(n)), orders(all, list.split('\u0001'))),
    Art: (n, all, list, size) => (said.push('art', id(n), size), all && orders(all, list.split('\u0001'))),
    Places: (n, at) => void said.push('places', n, at),
  };
  globalThis.hosts = { menu };
  const page = pageData();
  const { inside, panels } = furniture(page);
  // The old page is built when it is read: what is extra goes in afterwards, in both.
  const { dom, css, web, canvas, window, layout } = await old({
    page: true,
    swap: {
      // The check has to see the boxes, which nobody outside asks for.
      'unity/bridge/ui/window.ts': [['export const door = {', 'export const boxes = () => top;\nexport const door = {']],
    },
  });
  ORDERS = canvas.ORDERS;
  const { body, root, page: state } = dom;
  for (const [where, all] of inside) {
    const to = [...body.all()].find((e) => e.getAttribute('id') === where);
    if (to && !/^(input|select|canvas|video|img|textarea)$/.test(to.tag)) to.append(...all.map(dom.make));
  }
  body.append(...panels.map(dom.make));
  const all = [...body.all()];
  const at = new Map(all.map((e, i) => [e, i]));
  const name = (e) => (e ? `${at.get(e) ?? 'new'} ${e.tag}` : '');
  for (const e of all) for (const t of ['click', 'input', 'change', 'focus', 'blur']) e.addEventListener(t, (h) => h.target === e && said.push(t, at.get(e), e.value)); // prettier-ignore
  const g = globalThis;
  for (const t of ['keydown', 'keyup']) g.document.addEventListener(t, (e) => said.push(t, e.key, e.code));
  for (const t of ['resize', 'pointerdown']) g.addEventListener(t, (e) => said.push(t, e.button ?? 0));
  web.screen.addEventListener('mousemove', (e) => said.push('move', e.movementX, e.movementY));
  web.screen.addEventListener('mousedown', (e) => said.push('button', e.button, 'down'));
  web.screen.addEventListener('mouseup', (e) => said.push('button', e.button, 'up'));
  web.screen.addEventListener('wheel', (e) => said.push('scroll', e.deltaY));
  const below = new canvas.Canvas();
  Object.assign(below, { width: 1280, height: 720 });

  const { door } = window;
  const does = {
    attr: (i, k, v) => (v === null ? all[i].removeAttribute(k) : all[i].setAttribute(k, v)),
    style: (i, k, v) => all[i].style.setProperty(k, v),
    zoom: (v) => root.style.setProperty('--ui', v),
    text: (i, v) => (all[i].textContent = v),
    value: (i, v) => (all[i].value = v),
    checked: (i, v) => (all[i].checked = v),
    focus: (i, ring) => (all[i].focus(), (state.ring = ring), (state.changed = true)),
    scroll: (i, v) => ((all[i].scrollTop = v), (state.changed = true)),
    draw(i, n) {
      const p = all[i].getContext('2d');
      p.clearRect(0, 0, 999, 999);
      p.fillStyle = n % 2 ? '#123456' : 'rgba(1,2,3,0.5)';
      p.fillRect(n, 2, 30, 40);
      p.fillText('sign', n, 9);
      state.changed = true;
    },
    below(n) {
      const p = below.getContext('2d');
      p.clearRect(0, 0, 1280, 720);
      if (n) p.fillRect(n, n, 9, 9);
    },
    hold: (on) => (on ? web.screen.requestPointerLock() : door.loose()),
    size: (w, h, dots) => door.size(w, h, dots),
    move: (x, y, dx, dy) => door.move(x, y, dx, dy),
    button: (n, down) => door.button(n, down),
    wheel: (by) => door.wheel(by),
    key: (code, down, shift, ctrl) => door.key(code, down, { shift, ctrl }),
    type: (s) => door.type(s),
    paint: (now) => window.paintPage(now, below),
  };
  /** Everything there is to see now. */
  const look = () => {
    const out = said.splice(0);
    const n = (v) => v ?? -12345;
    const down = (b) => {
      out.push(b.el ? b.el.tag : (b.text ?? 'part'), b.x, b.y, b.w, b.h);
      if (b.text === undefined) out.push(n(b.base), n(b.first), b.inside, b.kids.length);
      for (const r of b.runs) out.push(r.text, r.x, r.y, r.w);
      for (const m of b.marks) out.push(m.x, m.y, m.w, m.h);
      if (b.el?.scrollTop) out.push('scrolled', b.el.scrollTop);
      b.kids.forEach(down);
    };
    const top = window.boxes();
    if (top) down(top);
    out.push(door.cursor(), String(door.shows()), name(state.focus), String(state.ring));
    return out;
  };
  const [steps, sums, dumps] = [[], [], []];
  let numbers = 0;
  /** One thing that happens, and what there is to see then. */
  const step = async (how, ...a) => {
    does[how](...a);
    for (let i = 0; i < 6; i++) await null;
    steps.push([how, ...a]);
    const seen = look();
    numbers += seen.length;
    sums.push(sum(seen));
    dumps.push(seen);
  };
  /** The same, with nobody looking yet. */
  const quiet = (how, ...a) => {
    does[how](...a);
    steps.push([how, ...a, 'quiet']);
    sums.push('');
    dumps.push(null);
  };
  const done = (more = {}) => ({
    text: JSON.stringify({ page, inside, panels, paper: menu.Paper, steps, sums, ...more }),
    check: (got) => {
      if (got.wrong === undefined) return got.missing === door.missing() ? (got.count === numbers ? null : `${numbers} things to see, ${got.count} in the new one`) : `missing: old ${door.missing()}, new ${got.missing}`; // prettier-ignore
      const [i, was, now] = [got.wrong, dumps[got.wrong], got.seen];
      let k = 0;
      while (k < was.length && (was[k] === now[k] || (was[k] !== was[k] && now[k] === null))) k++;
      const near = (l) => JSON.stringify(l.slice(Math.max(0, k - 14), k + 8));
      return `at step ${i} ${JSON.stringify(steps.slice(Math.max(0, i - 3), i + 1))}, thing ${k} of ${was.length}:\n  old ${near(was)}\n  new ${near(now)}`;
    },
  });
  return { step, quiet, done, all, at, body, root, door, state, css, layout, window, screens: panels.length };
}

/** The panels one can see one at a time: each a list of elements to bring up. */
export function panels({ all, at, body }) {
  const out = [];
  const kids = (e) => e.children.filter((c) => at.has(c));
  for (const e of kids(body)) {
    const inner = [...e.all()].filter((c) => at.has(c) && (c.getAttribute('data-view') || (c.tag === 'section' && c.getAttribute('data-screen')))); // prettier-ignore
    if (inner.length) for (const s of inner) out.push([at.get(e), at.get(s)]);
    else if (kids(e).length) out.push([at.get(e)]);
  }
  return { list: out, folds: all.flatMap((e, i) => (/^(section|div)$/.test(e.tag) && out.some((o) => o.includes(i)) ? [i] : [])) }; // prettier-ignore
}
/** Shows only this one, and everything that is hidden in it, if `open`. */
export function bring(s, { list, folds }, n, open) {
  const on = list[n];
  for (const i of folds) if (on.includes(i) === s.all[i].hasAttribute('hidden')) s.quiet('attr', i, 'hidden', on.includes(i) ? null : ''); // prettier-ignore
  if (!open) return;
  for (const e of s.all[on.at(-1)].all()) {
    if (!s.at.has(e)) continue;
    if (e.hasAttribute('hidden')) s.quiet('attr', s.at.get(e), 'hidden', null);
    if (e.tag === 'details' && !e.hasAttribute('open')) s.quiet('attr', s.at.get(e), 'open', '');
  }
}

/** Every screen, one at a time, in windows of these sizes: [w, h, dots, zoom]. */
export async function screens(seed, views) {
  const s = await sight(seed);
  const d = dice(seed);
  const p = panels(s);
  let now = 0;
  const paint = () => s.step('paint', (now += 0.3));
  s.quiet('below', 3);
  for (const [v, [w, h, dots, zoom]] of views.entries()) {
    s.quiet('size', w, h, dots);
    s.quiet('zoom', zoom);
    for (let n = 0; n < p.list.length; n++) {
      if (v === 0) {
        bring(s, p, n, false);
        await paint();
      }
      bring(s, p, n, true);
      await paint();
      const mine = [...s.all[p.list[n].at(-1)].all()].filter((e) => e.box.w > 0 && s.at.has(e));
      if (!mine.length) continue;
      // Typed in, scrolled, the ring on something, the mouse on something, a list open.
      for (const e of mine) {
        const i = s.at.get(e);
        if (e.types && d.int(2)) s.quiet('value', i, d.pick(['Biscuit', 'a much longer name than there is room for, by far', 'line one\nline two is long enough to break somewhere\n\nend'])); // prettier-ignore
        if (e.tag === 'canvas') s.quiet('draw', i, d.int(9));
        if (e.scrollTop === 0 && /auto|scroll/.test(s.css.styleOf(e, null)?.['overflow-y'] ?? '')) s.quiet('scroll', i, d.pick([40, 333, 99999])); // prettier-ignore
      }
      const can = mine.filter((e) => e.canFocus);
      if (can.length) s.quiet('focus', s.at.get(d.pick(can)), true);
      await paint();
      const over = d.pick(mine).box;
      await s.step('move', (over.x + over.w / 2) * zoom, (over.y + over.h / 2) * zoom, 0, 0);
      await paint();
      const list = mine.filter((e) => e.tag === 'select' && !e.disabled);
      if (!list.length) continue;
      s.quiet('focus', s.at.get(d.pick(list)), true);
      await s.step('key', 'Enter', true, false, false);
      await paint();
      await s.step('key', 'ArrowDown', true, false, false);
      await s.step('key', 'Escape', true, false, false);
    }
  }
  return s.done();
}

const KEYS = ['Tab', 'Tab', 'Tab', 'Enter', 'Space', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Escape', 'Backspace', 'Delete', 'Home', 'End', 'KeyV', 'KeyW', 'Digit4', 'ShiftLeft', 'F8']; // prettier-ignore
/** A player who does whatever comes to mind, `n` things of it. */
export async function play(seed, n) {
  const s = await sight(seed);
  const d = dice(seed);
  const p = panels(s);
  let now = 0;
  let zoom = 1;
  const { step } = s;
  await step('paint', now);
  for (let i = 0; i < n; i++) {
    if (i % 25 === 0) {
      bring(s, p, d.int(p.list.length), d.int(3) > 0);
      await step('paint', (now += 0.2));
    }
    if (i % 90 === 0) {
      s.quiet('zoom', (zoom = d.pick([1, 1, 1.25, 1.5, 0.8])));
      await step('size', d.pick([1280, 1920, 800]), d.pick([720, 1080, 600]), d.pick([1, 2, 1.5]));
    }
    const how = d.int(20);
    const seen = [...s.body.all()].filter((e) => e.box.w > 0 && e.box.h > 0);
    const list = seen.filter((e) => e.className.startsWith('pickRow'));
    const goal = list.length && d.int(3) ? d.pick(list) : d.int(3) ? d.pick(seen.filter((e) => e.canFocus || e.tag === 'label')) : d.pick(seen); // prettier-ignore
    if (how < 8 && goal) {
      const { x, y, w, h } = goal.box;
      await step('move', (x + w * d.next()) * zoom, (y + h * d.next()) * zoom, d.int(5), d.int(3));
      if (how < 6) {
        await step('button', 0, true);
        if (d.int(3) === 0) await step('move', (x + w * d.next()) * zoom, (y + h * d.next()) * zoom, 3, 0);
        if (d.int(3) === 0) await step('paint', (now += 0.05));
        await step('button', 0, false);
      }
    } else if (how < 9) await step('button', d.pick([0, 1, 2]), !!d.int(2));
    else if (how < 11) await step('wheel', d.pick([100, 240, -100, 37.5]));
    else if (how < 15) await step('key', d.pick(KEYS), d.int(6) > 0, d.int(4) === 0, d.int(4) === 0);
    else if (how < 17) await step('type', d.pick(['a', 'Hello, 4-letter word', 'ß🚔ﬁ', '\u0007x', 'WWW iii']));
    else if (how < 18) await step('below', d.int(4));
    else if (d.int(8) === 0) {
      await step('hold', true);
      await step('move', 5, 5, 2, 1);
      await step('button', 0, true);
      await step('wheel', 10);
      await step('key', 'KeyW', true, false, false);
      await step('hold', false);
    }
    if (d.int(2)) await step('paint', (now += d.pick([0.016, 0.3, 0.6])));
  }
  return s.done();
}
