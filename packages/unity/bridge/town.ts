/**
 * A place from C# (Assets/Scripts/Town, `globalThis.hosts.town`). What stands still (walls, streets, trees, furniture) Unity
 * keeps by itself; what lives (doors, set pieces, lamps, signs, the sky) goes there by the clock and by what the call says of it.
 * The browser's own copy stays where it is, because shots, blood and the replay's cameras feel their way along it, but it is no
 * longer looked at to draw a picture. Whatever C# has not got (the cars) is drawn as before, and without `hosts.town`
 * (or with --old-town) everything is.
 * build/swap.mjs puts this in place of render/levelView.ts.
 */
import * as THREE from 'three';
import { everyRoom, type Level } from '@ci/shared';
import * as real from '../../client/src/render/levelView';
import { elsewhere } from '../../client/src/render/elsewhere';
import { renderTime } from '../../client/src/render/timeOfDay';

export * from '../../client/src/render/levelView';

type Host = {
  /** Starts building a place, beside everything else. `knock`: without the tables that can be knocked about, and what is on them. */
  Begin(level: string, time: string | null, look: string | null, aniso: number, knock: boolean): void;
  /** How many things stand still there; waits until it is built. */
  Count(): number;
  /** Five numbers for each: where it hangs under the place, where in the group there (-1), its meshes, corners and their sum. */
  List(to: Float64Array): void;
  /** These are drawn from C# from now on. */
  Take(which: Int32Array, n: number): void;
  /** Only these of the meshes taken are away in this picture. */
  Hide(which: Int32Array, n: number): void;
  /** Whether the place is in this picture at all, and whether its sky, its haze and the light on people come from C#. */
  Show(on: boolean, leads: boolean): void;
  /** What lives there, or what a call added (`added`): how many numbers, and three for each: its sort, its meshes and corners. */
  Whats(added: boolean): number;
  What(added: boolean, to: Float64Array): void;
  /** These are drawn from C# from now on. */
  Live(added: boolean, which: Int32Array, n: number): void;
  Extra(props: string, lights: string): void;
  NoExtra(): void;
  /** Once a picture (TownHost.cs says which numbers): the clocks, and what the acts did to the pieces when that changed. */
  Frame(numbers: Float64Array, acts: string | null): void;
  /** What the call moved: its number, whether it is to be seen, where it is, its turn, its size. */
  Move(added: boolean, rows: Float64Array, n: number): void;
  Wedge(door: number, there: boolean): void;
};
const FIELDS = 5;
const host = () => (globalThis as { hosts?: { town?: Host } }).hosts?.town;

/** The place as it is drawn: a call only counts its own rooms, and which others there are is not in the level itself (`siteLevel`). */
const whole = (level: Level): string =>
  JSON.stringify(level.interior ? { ...level, interior: { ...level.interior, rooms: everyRoom(level) } } : level);

type Held = THREE.Object3D & { _held?: true };
let root: THREE.Object3D | null = null;
/** What C# has that has not been found here yet, and how many things there were when we last looked. */
let open: { at: number; index: number; inner: number; meshes: number; corners: number; sum: number }[] | null = null;
let looked = -1;
/** Every mesh that C# draws, in its order, and the trees and houses that are shown finer from near. */
let meshes: THREE.Object3D[] = [];
let lods: THREE.LOD[] = [];
let away = new Int32Array(0);
let gone = 0;
let shown = true;

/** What lives in a place, or what a call added to it, and is drawn from C#. */
type Living = { added: boolean; root: THREE.Object3D; all: { at: number; o: THREE.Object3D; was: Float64Array }[] };
let living: Living[] = [];
/** Their meshes, counted on from those that stand still. */
let alive: THREE.Object3D[] = [];
let doors: THREE.Object3D[] = [];
let wedged: boolean[] = [];
let sky = false;
/** The clocks, the shift, the light on people, the eye and the real time, as `Frame` wants them. */
const now = new Float64Array(8);
let acts: unknown;
let actsWas = '';

export const buildLevelView: typeof real.buildLevelView = (level, maxAniso, scene, look, only) => {
  const town = host();
  if (!town) return real.buildLevelView(level, maxAniso, scene, look, only);
  if (only) return added(town, real.buildLevelView(level, maxAniso, scene, look, only), only);
  town.Begin(whole(level), renderTime(), look ? JSON.stringify(look) : null, maxAniso, !!elsewhere.piece);
  const view = real.buildLevelView(level, maxAniso, scene, look);
  root = view.root;
  open = null;
  looked = -1;
  [meshes, alive, lods, living, wedged] = [[], [], [], [], []];
  doors = view.doors;
  gone = 0;
  shown = true;
  sky = false;
  now.fill(NaN);
  [acts, actsWas] = [undefined, ''];
  // It goes on here as well, because shots and the replay's cameras look at it; C# is told the same.
  const { strobe, shiftAt, applyPieces } = view;
  view.strobe = (t) => strobe.call(view, (now[0] = t));
  view.shiftAt = (k) => shiftAt.call(view, ((now[2] = k ?? NaN), k));
  view.applyPieces = (state, t) => applyPieces.call(view, (acts = state), (now[1] = t));
  return view;
};

/** What a call brings to a place that already stands. */
function added(town: Host, view: real.LevelView, only: NonNullable<Parameters<typeof real.buildLevelView>[4]>): real.LevelView {
  // Built before the first picture, there is nothing in C# yet to add it to: then it is simply drawn from here.
  if (!living.length) return view;
  town.Extra(JSON.stringify(only.props), JSON.stringify(only.lights));
  const mine = live(town, true, view.root);
  const { dispose } = view;
  view.dispose = () => {
    if (living.includes(mine)) {
      living = living.filter((l) => l !== mine);
      alive = living.flatMap((l) => l.all.flatMap((x) => below(x.o)));
      gone = -1;
      town.NoExtra();
    }
    dispose.call(view);
  };
  return view;
}

/** The same sum as `Measured` in StillTown.cs. */
function measured(top: THREE.Object3D): { meshes: number; corners: number; sum: number } {
  const p = { meshes: 0, corners: 0, sum: top.position.x + 2 * top.position.y + 3 * top.position.z };
  top.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    const at = (o as THREE.Mesh).geometry.attributes.position!;
    p.meshes++;
    p.corners += at.count;
    if (!at.count) return;
    for (const i of [0, at.count >> 1, at.count - 1]) p.sum += at.getX(i) + 2 * at.getY(i) + 3 * at.getZ(i);
  });
  return p;
}

function hold(top: Held): void {
  top.updateWorldMatrix(true, true);
  top._held = true;
  // It never moves, so nobody has to ask it where it is.
  const move = top.updateMatrixWorld;
  top.updateMatrixWorld = function (force) {
    if (force) move.call(this, force);
  };
  top.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o);
    if ((o as THREE.LOD).isLOD) lods.push(o as THREE.LOD);
  });
}

const below = (top: THREE.Object3D): THREE.Object3D[] => {
  const all: THREE.Object3D[] = [];
  const walk = (o: THREE.Object3D) => {
    if ((o as THREE.Mesh).isMesh) all.push(o);
    for (const c of o.children) if (!(c as Held)._held) walk(c);
  };
  walk(top);
  return all;
};

/** The same as `what` in LiveTown.cs. */
function sorted(o: THREE.Object3D): string {
  const x = o as { isPointLight?: true; isSpotLight?: true; isHemisphereLight?: true; isDirectionalLight?: true; isLight?: true };
  const sort = x.isPointLight ? 1 : x.isSpotLight ? 2 : x.isHemisphereLight ? 3 : x.isDirectionalLight ? 4 : x.isLight ? 5 : 0;
  let [n, corners] = [0, 0];
  o.traverse((m) => {
    if (!(m as THREE.Mesh).isMesh) return;
    n++;
    corners += (m as THREE.Mesh).geometry.attributes.position!.count;
  });
  return `${sort} ${n} ${corners}`;
}
/** Both sides make their things in the same order, so the first of a sort there is the first of that sort here. */
function live(town: Host, added: boolean, root: THREE.Object3D): Living {
  const said = new Float64Array(town.Whats(added));
  if (said.length) town.What(added, said);
  const free = new Map<string, number[]>();
  for (let i = 0; i < said.length; i += 3) {
    const k = `${said[i]} ${said[i + 1]} ${said[i + 2]}`;
    free.set(k, [...(free.get(k) ?? []), i / 3]);
  }
  const here = new Map<string, Held[]>();
  for (const o of root.children as Held[]) {
    if (o._held || o.userData.loose) continue;
    const k = sorted(o);
    // Dots and lamps in a group of their own count as well; what a lamp points at does not.
    if (k === '0 0 0' && !drawsAnything(o)) continue;
    here.set(k, [...(here.get(k) ?? []), o]);
  }
  const mine: Living = { added, root, all: [] };
  for (const [k, all] of free) {
    // One more here than there, and nobody knows which is which.
    const theirs = here.get(k);
    if (theirs?.length !== all.length) {
      missed += all.length;
      continue;
    }
    all.forEach((at, i) => mine.all.push({ at, o: theirs[i]!, was: new Float64Array(ROW) }));
  }
  living.push(mine);
  for (const { o } of mine.all) {
    alive.push(...below(o));
    o.traverse((x) => void ((x as THREE.LOD).isLOD && lods.push(x as THREE.LOD)));
    (o as Held)._held = true;
  }
  town.Live(added, Int32Array.from(mine.all, (x) => x.at), mine.all.length);
  if (!added) {
    // A place without a sky of its own has one plain colour behind it, which C# knows as well.
    sky = mine.all.length > 0 && !root.children.some((o) => o.name === 'sky' && !(o as Held)._held);
    town.Show(true, sky);
  }
  return mine;
}
function drawsAnything(top: THREE.Object3D): boolean {
  let any = false;
  top.traverse((o) => void (any ||= !!((o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite || (o as THREE.Light).isLight)));
  return any;
}
const ROW = 12;
let rows = new Float64Array(ROW * 64);
/** Says what the call has moved since the last picture. */
function moved(town: Host, l: Living): void {
  let n = 0;
  for (const { at, o, was } of l.all) {
    const { position: p, quaternion: q, scale: s } = o;
    // prettier-ignore
    if (was[0] === at + 1 && was[1] === +o.visible && was[2] === p.x && was[3] === p.y && was[4] === p.z && was[5] === q.x && was[6] === q.y && was[7] === q.z && was[8] === q.w && was[9] === s.x && was[10] === s.y && was[11] === s.z) continue;
    was[0] = at + 1;
    was[1] = +o.visible;
    p.toArray(was, 2);
    q.toArray(was, 5);
    s.toArray(was, 9);
    if ((n + 1) * ROW > rows.length) {
      const more = new Float64Array(rows.length * 2);
      more.set(rows);
      rows = more;
    }
    rows.set(was, n * ROW);
    rows[n++ * ROW] = at;
  }
  if (n) town.Move(l.added, rows, n);
}

let missed = 0;
const eye = new THREE.Vector3();
/** Everything that lives, as it is in this picture. */
function tell(town: Host, camera: THREE.Camera, bodyLight: number): void {
  now[3] = bodyLight;
  eye.setFromMatrixPosition(camera.matrixWorld).toArray(now, 4);
  now[7] = performance.now();
  const text = JSON.stringify(acts ?? null);
  town.Frame(now, text === actsWas ? null : text);
  actsWas = text;
  for (const l of living) moved(town, l);
  doors.forEach((d, i) => {
    const there = d.getObjectByName('wedge')?.visible ?? false;
    if (there !== wedged[i]) town.Wedge(i, (wedged[i] = there));
  });
}

function find(town: Host): void {
  // Without the models that limp.ts put in for its tables: C# has no such thing, and counts without them.
  const all = root!.children.filter((o) => !o.userData.loose);
  if (!open) {
    const n = town.Count();
    const said = new Float64Array(n * FIELDS);
    town.List(said);
    open = Array.from({ length: n }, (_, i) => {
      const [index, inner, count, corners, sum] = said.subarray(i * FIELDS) as unknown as number[];
      return { at: i, index: index!, inner: inner!, meshes: count!, corners: corners!, sum: sum! };
    });
  }
  const known = new Map<Held, ReturnType<typeof measured>>();
  const fits = (o: Held | undefined, p: (typeof open)[number]): boolean => {
    if (!o || o._held) return false;
    let m = known.get(o);
    if (!m) known.set(o, (m = measured(o)));
    return m.meshes === p.meshes && m.corners === p.corners && Math.abs(m.sum - p.sum) < 0.02 * (p.meshes + 1);
  };
  const took: number[] = [];
  open = open.filter((p) => {
    // At its own number, or else (when something of today's was put in between) wherever it fits.
    const o = p.inner < 0
      ? fits(all[p.index], p) ? all[p.index] : all.find((x) => fits(x, p))
      : [all[p.index]?.children[p.inner]].find((x) => fits(x, p)); // prettier-ignore
    if (!o) return true;
    hold(o);
    took.push(p.at);
    return false;
  });
  if (took.length) town.Take(Int32Array.from(took), took.length);
}

/** Before a picture is written down: takes over what C# has, and says what a replay's camera has cleared out of its way. */
export function before(scene: THREE.Object3D, camera: THREE.Camera, bodyLight: number): void {
  const town = host();
  if (!town || !root) return;
  let top: THREE.Object3D = root;
  let on = top.visible;
  while (top.parent) on &&= (top = top.parent).visible;
  on &&= top === scene;
  if (on !== shown) {
    shown = on;
    if (living.length) town.Show(on, on && sky);
  }
  if (!on) return;
  // The street props come from files, a little after the rest.
  if (looked !== root.children.length) {
    looked = root.children.length;
    if (!open || open.length) find(town);
    if (!living.length && meshes.length) live(town, false, root);
  }
  if (living.length) tell(town, camera, bodyLight);
  for (const l of lods) l.update(camera);
  let n = 0;
  let same = true;
  const look = (all: THREE.Object3D[], from: number) => {
    for (let i = 0; i < all.length; i++) {
      const m = all[i]!;
      if (m.visible || (m.parent as THREE.LOD).isLOD) continue;
      if (n === away.length) {
        const more = new Int32Array(n * 2 + 16);
        more.set(away);
        away = more;
      }
      if (away[n] !== i + from) [away[n], same] = [i + from, false];
      n++;
    }
  };
  look(meshes, 0);
  look(alive, meshes.length);
  if (same && n === gone) return;
  gone = n;
  town.Hide(away, n);
}
/** Whether the sky, the haze and the light on people come from C# in this picture. */
export const leads = (): boolean => sky && shown;

/** Whether C# draws this and what hangs from it. */
export function held(o: THREE.Object3D): boolean {
  return !!(o as Held)._held;
}

/** For the log: how many things C# draws, and how many of its own it did not find here. */
export const told = (): string => `TOWN ${meshes.length} still and ${alive.length} living meshes from C#, ${open?.length ?? 0} and ${missed} things not found`;
export const missing = (): string =>
  (open ?? []).slice(0, 5).map((p) => ` (${p.index}.${p.inner}: ${p.meshes} meshes, ${p.corners} corners)`).join('');
