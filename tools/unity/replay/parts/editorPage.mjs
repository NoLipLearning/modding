// The level editor as it stands on the page: its bar, lists, words and plan pressed, dragged, scrolled and typed at, on the
// old page of the Unity version and on the C# one. What the plan itself looks like is in planner.mjs.
import process from 'node:process';
import { old, dice } from '../../front/old.mjs';
import { play } from '../../front/pressPlay.mjs';
import { pinned, put } from '../kit.mjs';
pinned('client/src/editor/editor.ts', 'client/src/editor/mount.ts');

const all = await old({
  page: true,
  files: { edit: 'client/src/editor/mount.ts', content: 'client/src/content.ts' },
  swap: {
    // A canvas made by code has no id, no class and no ears on the stand-in page, so there the plan cannot be clicked. A
    // browser's can, and that is what the C# has to match: here it is one that came with the page.
    'client/src/editor/editor.ts': [["el('canvas', 'ed-canvas')", '(globalThis as any).plan()']],
    'client/src/editor/mount.ts': [
      ['setTryOut(level);', 'setTryOut(level); (globalThis as any).tried(level.id);'],
      ['setTryOut(null);', 'setTryOut(null); (globalThis as any).tried(null);'],
    ],
  },
});
const { dom } = all;
// Both pages are laid out by hand here, so that neither depends on the painter.
dom.page.lay = () => {};
globalThis.plan = () => Object.assign(new dom.Art('canvas'), { className: 'ed-canvas' });
const d = dice(77);
const yes = (p) => d.next() < p;
const $ = (sel) => dom.root.querySelector(sel);
const box = ([x, y, w, h]) => ({ x, y, w, h });
let last;
const shape = (e) =>
  `${e.tag}#${e.id}.${e.className}${e.hidden ? ' hidden' : ''}(${e.children.map(shape).join(' ')})`;
globalThis.tried = (id) => p.log.push(`tried ${id}`);
const p = play(all, {
  watch: ['.ed-bar', '#edStatus', '.ed-help'],
  own: {
    boxes: (r, c) => {
      $('.ed-wrap').box = box(r);
      $('#edCanvas').box = box(c);
    },
    mouse: (sel, type, clientX, clientY, button, deltaY) => p.log.push(`${$(sel).tell(type, { clientX, clientY, button, deltaY })}`), // prettier-ignore
    keyAt: (sel, code, shiftKey, ctrlKey, metaKey) => p.log.push(`${$(sel).tell('keydown', { code, key: code, shiftKey, ctrlKey, metaKey })}`), // prettier-ignore
    resize: () => dom.send('resize'),
    back: () => p.log.push(`back ${mount.backFromCall()}`),
    open: (id) => mount.editor.open(id ?? undefined),
    tree: () => {
      const c = $('#edCanvas').canvas;
      // A new size may be told twice.
      while (c.orders[0] === all.canvas.ORDERS.indexOf('size')) c.orders = c.orders.slice(4);
      const now = `${shape($('#editor'))} ${c.width}x${c.height} ${c.orders.length}`;
      if (now !== last) p.log.push((last = now));
      c.orders = [];
    },
  },
});
const mount = all.edit.mountEditor((o) => p.log.push(`start ${o.mission ?? ''} ${o.levelId ?? ''}`), {
  show: () => p.log.push('menu'),
  hide: () => p.log.push('no menu'),
});
const act = async (...a) => {
  await p.act(...a);
  await p.act('tree');
};
const levels = Object.keys(all.content.RAW_LEVELS);
const buttons = '.ed-bar button';
const id = (sel) => ['press', `#${sel}`, 0];

await act('back');
await act('press', '#editorBtn', 0);
await act('boxes', [10, 80, 900, 500], [10, 80, 900, 500]);
await act('resize');
for (let i = 0; i < 2500; i++) {
  if (!mount.editor.isOpen) {
    await act(...d.pick([['back'], ['press', '#editorBtn', 0], ['open', d.pick([null, ...levels])], ['keyAt', '#editorBtn', 'KeyR', false, false, false]])); // prettier-ignore
    continue;
  }
  const at = () => [10 + d.next() * 900, 80 + d.next() * 500];
  const how = d.next();
  if (how < 0.2) await act('mouse', '#edCanvas', 'mousedown', ...at(), yes(0.2) ? 2 : 0, 0);
  else if (how < 0.4)
    await act('mouse', d.pick(['#edCanvas', '.ed-help', '#edSave']), 'mousemove', ...at(), 0, 0);
  else if (how < 0.5) await act('mouse', d.pick(['#edCanvas', '.ed-bar']), 'mouseup', ...at(), 0, 0);
  else if (how < 0.56) await act('mouse', '#edCanvas', 'wheel', ...at(), 0, d.pick([-100, 100]));
  else if (how < 0.58) await act('mouse', '#edCanvas', 'contextmenu', ...at(), 2, 0);
  else if (how < 0.7)
    await act('keyAt', d.pick(['#edCanvas', '#edAdd', '#edLevel']), d.pick(['KeyR', 'Delete', 'Backspace', 'KeyZ', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'KeyQ']), yes(0.3), yes(0.4), yes(0.1)); // prettier-ignore
  else if (how < 0.74) await act('set', '#edLevel', 0, d.pick(levels));
  else if (how < 0.8) await act('set', '#edAddKind', 0, d.pick(['wall', 'block', 'sofa', 'table', 'bed']));
  else if (how < 0.95) await act('press', buttons, d.int(4));
  else if (how < 0.97) await act(...id(d.pick(['edTry', 'edSave', 'edClose'])));
  else {
    const r = [d.int(40), 60 + d.int(40), 200 + d.next() * 1200, 150 + d.next() * 700];
    await act('boxes', r, r);
    if (yes(0.8)) await act('resize');
  }
}
const { text, want } = p.done();
const more = {
  levels: all.content.RAW_LEVELS,
  calls: all.content.CATALOG.incidents.map((i) => [i.id, i.level]),
};
put('page', { text, levels: JSON.stringify(more.levels), calls: more.calls }, want);
const heard = {};
for (const w of want)
  for (const l of w.log) heard[l.split(' ')[0].slice(0, 12)] = (heard[l.split(' ')[0].slice(0, 12)] ?? 0) + 1;
console.log(`${want.length} steps; heard: ${JSON.stringify(heard)}`);
process.exit(0);
