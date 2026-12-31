// The whole level editor with its mouse, keys, buttons and pictures: the old one runs on a made-up page that writes down
// what it is told, the C# on a panel that does the same.
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { URL } from 'node:url';
import { loadLevel, FURNITURE_KINDS } from '@ci/shared';
import { CATALOG, pinned, put } from '../kit.mjs';
pinned(
  'client/src/editor/editor.ts',
  'client/src/editor/mount.ts',
  'client/src/editor/plan.ts',
  'client/src/editor/ops.ts',
  'shared/src/level.ts',
  'client/src/ui/dom.ts',
);

const sha = (s) => createHash('sha256').update(s).digest('hex');
let log = [];
const boxes = { room: { x: 0, y: 0, w: 1000, h: 600 }, canvas: { x: 0, y: 0, w: 1000, h: 600 } };
const rect = (b) => ({ left: b.x, top: b.y, width: b.w, height: b.h });

// ---- The page ----
class El {
  constructor(tag) {
    Object.assign(this, { tag, tagName: tag.toUpperCase(), kids: [], on: {}, id: '' });
    this.classList = { toggle: (c, on) => log.push(['say', this.text, on]) };
  }
  append(...k) {
    this.kids.push(...k);
    if (this.tag === 'select' && this.now === undefined) this.now = k[0]?.value;
  }
  replaceChildren() {
    this.kids = [];
  }
  addEventListener(name, fn) {
    (this.on[name] ??= []).push(fn);
  }
  fire(name, e = {}) {
    for (const fn of this.on[name] ?? []) fn(e);
  }
  set textContent(t) {
    this.text = t;
  }
  get textContent() {
    return this.text;
  }
  set hidden(v) {
    log.push(['show', !v]);
  }
  get value() {
    return this.now ?? '';
  }
  set value(v) {
    this.now = v;
    log.push(['chosen', this.id, v]);
  }
  getBoundingClientRect() {
    return rect(boxes.room);
  }
  click() {
    log.push(['file', this.download, sha(this.href)]);
  }
}
const [root, button, windowOf] = [new El('div'), new El('button'), new El('window')];
let paper;
globalThis.window = windowOf;
globalThis.Option = class { constructor(text, value) { Object.assign(this, { text, value }); } }; // prettier-ignore
globalThis.Blob = class { constructor(parts) { this.all = parts.join(''); } }; // prettier-ignore
URL.createObjectURL = (b) => b.all;
URL.revokeObjectURL = () => {};
globalThis.document = {
  getElementById: (id) => (id === 'editor' ? root : button),
  createElement: (tag) => (tag === 'canvas' ? (paper = sheet()) : new El(tag)),
  pointerLockElement: null,
  exitPointerLock() {
    this.pointerLockElement = null;
    log.push(['free']);
  },
};
const { Canvas, Book, ORDERS } = await import('../../../../packages/unity/bridge/page.ts');
function sheet() {
  const c = new Canvas();
  c.book = new Book();
  const e = new El('canvas');
  c.addEventListener = (n, fn) => e.addEventListener(n, fn);
  c.fire = (n, x) => e.fire(n, x);
  c.getBoundingClientRect = () => rect(boxes.canvas);
  return c;
}

// ---- The levels, and one that is wrong in several ways ----
const folder = new URL('../../../../content/levels/', import.meta.url);
const files = readdirSync(folder).sort();
const levels = Object.fromEntries(
  files.map((f) => loadLevel(JSON.parse(readFileSync(new URL(f, folder), 'utf8')))).map((l) => [l.id, l]),
);
const crooked = globalThis.structuredClone(levels.house);
crooked.id = 'crooked';
crooked.interior.walls.push({ from: { x: 0, z: 0 }, to: { x: 3, z: 2 }, openings: [{ at: 2, width: 0.5, kind: 'door' }, { at: 1, width: 0.6, kind: 'window' }, { at: 0.3, width: 0.5, kind: 'gap' }] }); // prettier-ignore
crooked.interior.walls.push({ from: { x: 1, z: 1 }, to: { x: 1, z: 1 } });
for (const [i, params] of [
  undefined,
  {},
  { w: '2', d: '0.5', color: 'teal' },
  { w: 3, color: 255 },
  { w: true, d: null, color: 0 },
].entries())
  crooked.props.push({
    kind: 'block',
    pos: { x: i * 3, y: 0, z: -4 },
    rotY: i / 3,
    ...(params ? { params } : {}),
  });
crooked.interior.furniture.push({ kind: 'sofa', pos: { x: 5, y: 0, z: 5 }, rotY: -4.8, color: '#123456' });
const lost = {
  ...globalThis.structuredClone(levels['motel-room']),
  id: 'lost',
  place: [{ id: 'x', level: 'nowhere', at: { x: 0, z: 0 } }],
};
const extra = { crooked, lost };
globalThis.stand = {
  CATALOG,
  RAW_LEVELS: { ...levels, ...extra },
  setTryOut: (l) => log.push(['tryOut', l && sha(JSON.stringify(l))]),
};
// The game's own list of levels is made by its bundler; mount.ts gets this one.
registerHooks({
  resolve: (name, from, next) =>
    name === '../content' && from.parentURL?.includes('/editor/mount')
      ? {
          url: 'data:text/javascript,export const { CATALOG, RAW_LEVELS, setTryOut } = globalThis.stand;',
          shortCircuit: true,
          format: 'module',
        }
      : next(name, from),
});
const { mountEditor } = await import('../../../../packages/client/src/editor/mount.ts');

const calls = CATALOG.incidents.map((i) => [i.id, i.level]);
const all = Object.keys(globalThis.stand.RAW_LEVELS);
let [events, pictures, numbers] = [0, 0, 0];
const said = {};
for (const [run, id] of all.entries()) {
  let seed = 4242 + run;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), (seed >>> 5) / 2 ** 27);
  const int = (k) => Math.floor(rnd() * k);
  const of = (l) => l[int(l.length)];
  log = [];
  Object.assign(windowOf, { on: {} });
  Object.assign(button, { on: {} });
  root.kids = [];
  const { editor, backFromCall } = mountEditor(
    (o) => log.push(['start', o.mission ?? null, o.levelId ?? null]),
    { show: () => log.push(['menu', true]), hide: () => log.push(['menu', false]) },
  );
  const [bar, , , help] = root.kids;
  const by = (name) => bar.kids.find((k) => k.id === name);
  const look = bar.kids.map((k) => ({
    id: k.id,
    ...(k.tag === 'select'
      ? { choices: k.kids.map((o) => [o.text, o.value]) }
      : { text: k.text, look: k.className }),
  }));
  const [todo, out] = [[], []];
  let mouse = [500, 300];
  let down = false;

  function act(t) {
    todo.push(t);
    log = [];
    let back;
    try {
      const at = { clientX: t[1], clientY: t[2], preventDefault() {} };
      if (t[0] === 'button') button.fire('click');
      else if (t[0] === 'back') back = backFromCall();
      else if (t[0] === 'open') editor.open(t[1] ?? undefined);
      else if (t[0] === 'boxes') [boxes.room, boxes.canvas] = [t[1], t[2]];
      else if (t[0] === 'lock') globalThis.document.pointerLockElement = {};
      else if (t[0] === 'resize') windowOf.fire('resize');
      else if (t[0] === 'down') paper.fire('mousedown', { ...at, button: t[3] });
      else if (t[0] === 'move') windowOf.fire('mousemove', at);
      else if (t[0] === 'up') windowOf.fire('mouseup');
      else if (t[0] === 'wheel') paper.fire('wheel', { ...at, deltaY: t[3] });
      else if (t[0] === 'press') by(t[1]).fire('click');
      else if (t[0] === 'choose') {
        by(t[1]).now = t[2];
        by(t[1]).fire('change');
      } else if (t[0] === 'key') {
        back = false;
        windowOf.fire('keydown', { code: t[1], ctrlKey: t[2] === 1, metaKey: t[2] === 2, shiftKey: t[3], target: { tagName: t[4] ? 'SELECT' : 'BODY' }, preventDefault: () => (back = true) }); // prettier-ignore
      }
    } catch {
      log.push(['broke']);
      back = undefined;
    }
    let o = paper.orders;
    while (o[0] === ORDERS.indexOf('size')) o = o.slice(4);
    paper.orders = [];
    const known = log.some((x) => x[0] === 'say') || out.length > 0;
    const info = known && todo.some((x) => x[0] === 'open' || x[0] === 'button') ? editor.info() : null;
    const p = editor.toScreen(1.5, -2.25);
    out.push({
      log, open: editor.isOpen, at: [p.x, p.y], size: [paper.width, paper.height], ...(back === undefined ? {} : { back }),
      ...(info ? { pick: info.pick, label: info.label } : {}),
      ...(o.length ? { drawn: o.length, picture: sha(o.join(',')) } : {}),
      ...(o.length && (out.length % 40 === 3 || o.length < 1500) ? { orders: o } : {}),
    }); // prettier-ignore
    for (const [w, x] of log) if (w === 'say') said[x.split(':')[0]] = (said[x.split(':')[0]] ?? 0) + 1;
    if (o.length) pictures++;
    numbers += o.length;
  }
  /** Where the mouse goes: often right onto something. */
  function aim() {
    const l = editor.info().level;
    const c = of([
      of(Object.values(l.points)), of(l.props)?.pos, of(l.interior?.furniture ?? [])?.pos, of(l.interior?.walls ?? [])?.from, of(l.place ?? [])?.at, of(Object.values(of(l.sites ?? [])?.points ?? {})), null,
    ]); // prettier-ignore
    if (!c)
      return (mouse = [boxes.canvas.x + rnd() * boxes.canvas.w, boxes.canvas.y + rnd() * boxes.canvas.h]);
    const p = editor.toScreen(c.x, c.z);
    return (mouse = [Math.round(p.x) + int(3) - 1, Math.round(p.y) + int(3) - 1]);
  }
  const room = () => {
    const b = { x: int(40), y: 60 + int(10) + 0.5, w: 200 + int(1400) + rnd(), h: 180 + int(800) + rnd() };
    return [
      'boxes',
      b,
      { ...b, w: rnd() < 0.8 ? Math.max(320, Math.round(b.w)) : 777, h: Math.max(240, Math.round(b.h)) },
    ];
  };

  act(['move', 5, 5]);
  act(['back']);
  act(['key', 'KeyR', 0, false, false]);
  act(['wheel', 100, 100, -1]);
  act(room());
  if (rnd() < 0.5) act(['lock']);
  if (run % 3 === 0) act(['open', id]);
  else {
    act(['button']);
    act(['choose', 'edLevel', id]);
  }
  for (let i = 0; i < 260; i++) {
    const dice = rnd();
    if (!editor.isOpen) {
      if (dice < 0.3) act(['back']);
      else if (dice < 0.6) act(['button']);
      else if (dice < 0.9) act(['open', of([null, id])]);
      else act(['key', of(['KeyR', 'Delete']), 0, false, false]);
    } else if (dice < 0.22) {
      act(['down', ...aim(), rnd() < 0.15 ? 2 : 0]);
      down = true;
    } else if (dice < 0.5) act(['move', (mouse[0] += int(61) - 30), (mouse[1] += int(61) - 30)]);
    else if (dice < 0.6 || (down && dice < 0.68)) {
      act(['up']);
      down = false;
    } else if (dice < 0.72) act(['wheel', ...aim(), of([-100, -100, 100, 0])]);
    else if (dice < 0.82)
      act([
        'key',
        of([
          'KeyR',
          'Delete',
          'Backspace',
          'KeyZ',
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'ArrowUp',
          'KeyQ',
        ]),
        of([0, 0, 1, 1, 2]),
        rnd() < 0.3,
        rnd() < 0.1,
      ]);
    else if (dice < 0.85) act(['choose', 'edAddKind', of(['wall', 'block', ...FURNITURE_KINDS])]);
    else if (dice < 0.965) act(['press', of(['edAdd', 'edAdd', 'edRotate', 'edDelete', 'edUndo', 'edUndo'])]);
    else if (dice < 0.98) act(['press', of(['edSave', 'edTry', 'edClose'])]);
    else if (dice < 0.99) {
      act(room());
      act(['resize']);
    } else act(['lock']);
  }
  act(['press', 'edSave']);
  act(['press', 'edTry']);
  act(['back']);
  act(['choose', 'edLevel', all[(run + 5) % all.length]]);
  act(['open', id]);
  events += todo.length;
  put(
    id,
    { files, extra: JSON.stringify(extra), calls, todo },
    { look, help: help.text, out, words: paper.book.list },
  );
}
console.log(
  `${events} things done, ${pictures} pictures of ${numbers} numbers; said: ${JSON.stringify(said)}`,
);
process.exit(0);
