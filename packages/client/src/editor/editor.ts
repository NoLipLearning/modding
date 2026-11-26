import { FURNITURE_KINDS, saveLevel, type FurnitureKind, type Level } from '@ci/shared';
import { drawPlan } from './plan';
import {
  addBlock,
  addFurniture,
  addWall,
  editState,
  movePick,
  pickAt,
  pickLabel,
  removePick,
  rotatePick,
  undo,
  type EditState,
  type Pick,
} from './ops';

export type EditorHandlers = {
  /** Every level file as written, by id. */
  levels: Record<string, Level>;
  /** The same levels with other levels' buildings placed in, for drawing those faintly. */
  placed(level: Level): Level;
  /** Plays the edited level (its own mission). */
  tryOut(level: Level): void;
  close(): void;
};

export type Editor = {
  open(levelId?: string): void;
  readonly isOpen: boolean;
  /** Test hook: the level as edited, the pick, and screen position of a world spot. */
  info(): { level: Level; pick: Pick | null; label: string };
  toScreen(x: number, z: number): { x: number; y: number };
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const SNAP = 0.1;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;

/**
 * The level editor: a top-down plan of a level file where walls, furniture, props, placed
 * buildings and named points can be picked, dragged, turned, added and removed, then tried out
 * in game or saved as the level's JSON file.
 */
export function createEditor(root: HTMLElement, h: EditorHandlers): Editor {
  let s: EditState | null = null;
  let pick: Pick | null = null;
  let open = false;
  // View: metres to pixels and the world spot at the canvas centre.
  const cam = { x: 0, z: 0, scale: 6 };

  root.replaceChildren();
  const bar = el('div', 'ed-bar');
  const levelSel = el('select');
  levelSel.id = 'edLevel';
  for (const id of Object.keys(h.levels)) levelSel.append(new Option(id, id));
  const addSel = el('select');
  addSel.id = 'edAddKind';
  addSel.append(new Option('Wall', 'wall'), new Option('Block', 'block'));
  for (const k of FURNITURE_KINDS) addSel.append(new Option(k[0]!.toUpperCase() + k.slice(1), k));
  const btn = (id: string, text: string, cls = 'btn2 small') => {
    const b = el('button', cls, text);
    b.id = id;
    b.type = 'button';
    return b;
  };
  const addBtn = btn('edAdd', 'Add');
  const rotBtn = btn('edRotate', 'Turn (R)');
  const delBtn = btn('edDelete', 'Remove (Del)');
  const undoBtn = btn('edUndo', 'Undo (Ctrl+Z)');
  const tryBtn = btn('edTry', 'Try it', 'btn small');
  const saveBtn = btn('edSave', 'Save file');
  const closeBtn = btn('edClose', 'Menu');
  bar.append(levelSel, addSel, addBtn, rotBtn, delBtn, undoBtn, tryBtn, saveBtn, closeBtn);
  const status = el('div', 'ed-status');
  status.id = 'edStatus';
  const help = el(
    'div',
    'ed-help',
    'Click to pick · drag to move (0.1 m steps) · R turn · Delete remove · Ctrl+Z undo · wheel zoom · right-drag pan',
  );
  const canvas = el('canvas', 'ed-canvas');
  canvas.id = 'edCanvas';
  // The plan fills a box that flexes; the canvas is sized to it, never the other way round.
  const wrap = el('div', 'ed-wrap');
  wrap.append(canvas);
  root.append(bar, status, wrap, help);
  const ctx = canvas.getContext('2d')!;

  const toScreen = (x: number, z: number) => ({
    x: canvas.width / 2 + (x - cam.x) * cam.scale,
    y: canvas.height / 2 + (z - cam.z) * cam.scale,
  });
  const toWorld = (px: number, py: number) => ({
    x: cam.x + (px - canvas.width / 2) / cam.scale,
    z: cam.z + (py - canvas.height / 2) / cam.scale,
  });

  function say(text: string, bad = false): void {
    status.textContent = text;
    status.classList.toggle('bad', bad);
  }
  const describe = () => say(s && pick ? pickLabel(s.level, pick) : 'Nothing picked');

  function load(id: string): void {
    const l = h.levels[id];
    if (!l) return;
    s = editState(l);
    pick = null;
    levelSel.value = id;
    const b = l.bounds;
    cam.x = (b.minX + b.maxX) / 2;
    cam.z = (b.minZ + b.maxZ) / 2;
    fit();
    cam.scale = Math.min(canvas.width / (b.maxX - b.minX), canvas.height / (b.maxZ - b.minZ)) * 0.95;
    describe();
    draw();
  }

  function fit(): void {
    const r = wrap.getBoundingClientRect();
    canvas.width = Math.max(320, Math.round(r.width));
    canvas.height = Math.max(240, Math.round(r.height));
  }

  function draw(): void {
    if (!open || !s) return;
    drawPlan(ctx, cam, s.level, s.level.place?.length ? h.placed(s.level) : null, pick);
  }

  // Mouse: left picks and drags, right drags the view, the wheel zooms about the cursor.
  let drag: { kind: 'move' | 'pan'; x: number; y: number; moved: { x: number; z: number } } | null = null;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('mousedown', (e) => {
    if (!s) return;
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    if (e.button === 2) {
      drag = { kind: 'pan', x: px, y: py, moved: { x: 0, z: 0 } };
      return;
    }
    const w = toWorld(px, py);
    pick = pickAt(s.level, w.x, w.z, 10 / cam.scale + 0.2);
    describe();
    draw();
    if (pick) drag = { kind: 'move', x: px, y: py, moved: { x: 0, z: 0 } };
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag || !s) return;
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    if (drag.kind === 'pan') {
      cam.x -= (px - drag.x) / cam.scale;
      cam.z -= (py - drag.y) / cam.scale;
      drag.x = px;
      drag.y = py;
      draw();
      return;
    }
    // Moves in 0.1 m steps from where the drag started; the first step starts an undo entry.
    const want = { x: snap((px - drag.x) / cam.scale), z: snap((py - drag.y) / cam.scale) };
    const dx = want.x - drag.moved.x;
    const dz = want.z - drag.moved.z;
    if (!pick || (Math.abs(dx) < 1e-9 && Math.abs(dz) < 1e-9)) return;
    const first = drag.moved.x === 0 && drag.moved.z === 0;
    if (!first) undo(s);
    movePick(s, pick, want.x, want.z);
    drag.moved = want;
    describe();
    draw();
  });
  window.addEventListener('mouseup', () => {
    drag = null;
  });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const before = toWorld(e.clientX - r.left, e.clientY - r.top);
      cam.scale = Math.min(120, Math.max(1.5, cam.scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      const after = toWorld(e.clientX - r.left, e.clientY - r.top);
      cam.x += before.x - after.x;
      cam.z += before.z - after.z;
      draw();
    },
    { passive: false },
  );

  function turn(): void {
    if (!s || !pick) return;
    rotatePick(s, pick);
    describe();
    draw();
  }
  function remove(): void {
    if (!s || !pick) return;
    if (!removePick(s, pick)) return say('Named points stay: missions use them. Drag it instead.', true);
    pick = null;
    describe();
    draw();
  }
  function back(): void {
    if (!s) return;
    if (!undo(s)) return say('Nothing to undo');
    pick = null;
    describe();
    draw();
  }
  function add(): void {
    if (!s) return;
    const at = { x: snap(cam.x), z: snap(cam.z) };
    const k = addSel.value;
    pick =
      k === 'wall'
        ? addWall(s, at)
        : k === 'block'
          ? addBlock(s, at)
          : addFurniture(s, k as FurnitureKind, at);
    describe();
    draw();
  }
  function save(): void {
    if (!s) return;
    let text: string;
    try {
      text = saveLevel(s.level);
    } catch (err) {
      return say(`Can't save: ${(err as Error).message.split('\n')[0]}`, true);
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = `${s.level.id}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say(`Saved ${s.level.id}.json. Put it in content/levels/ to keep it.`);
  }

  window.addEventListener('keydown', (e) => {
    if (!open || (e.target as HTMLElement).tagName === 'SELECT') return;
    if (e.code === 'KeyR') turn();
    else if (e.code === 'Delete' || e.code === 'Backspace') remove();
    else if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) back();
    else if (pick && s && e.code.startsWith('Arrow')) {
      e.preventDefault();
      const d = e.shiftKey ? 1 : SNAP;
      const dx = e.code === 'ArrowLeft' ? -d : e.code === 'ArrowRight' ? d : 0;
      const dz = e.code === 'ArrowUp' ? -d : e.code === 'ArrowDown' ? d : 0;
      movePick(s, pick, dx, dz);
      describe();
      draw();
    }
  });
  window.addEventListener('resize', () => {
    if (!open) return;
    fit();
    draw();
  });
  levelSel.addEventListener('change', () => load(levelSel.value));
  addBtn.addEventListener('click', add);
  rotBtn.addEventListener('click', turn);
  delBtn.addEventListener('click', remove);
  undoBtn.addEventListener('click', back);
  saveBtn.addEventListener('click', save);
  tryBtn.addEventListener('click', () => {
    if (!s) return;
    try {
      saveLevel(s.level);
    } catch (err) {
      return say(`Can't play it yet: ${(err as Error).message.split('\n')[0]}`, true);
    }
    hide();
    h.tryOut(s.level);
  });
  closeBtn.addEventListener('click', () => {
    hide();
    h.close();
  });

  function hide(): void {
    open = false;
    root.hidden = true;
  }

  return {
    open(levelId) {
      // The editor uses a free mouse, even straight from a call that had it locked.
      if (document.pointerLockElement) document.exitPointerLock();
      root.hidden = false;
      open = true;
      fit();
      // Coming back from trying a level keeps the edits.
      if (levelId && levelId !== s?.level.id) load(levelId);
      else if (!s) load(levelSel.value);
      else draw();
    },
    get isOpen() {
      return open;
    },
    info: () => ({ level: s!.level, pick, label: status.textContent ?? '' }),
    toScreen: (x, z) => {
      const p = toScreen(x, z);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + (p.x * r.width) / canvas.width, y: r.top + (p.y * r.height) / canvas.height };
    },
  };
}
