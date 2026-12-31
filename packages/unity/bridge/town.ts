/**
 * The still part of a place from C# (Assets/Scripts/Town/StillTown.cs, `globalThis.hosts.town`): walls, streets, trees, furniture.
 * The browser's own copy stays where it is, because shots, blood and the replay's cameras feel their way along it, but it is no
 * longer looked at to draw a picture. Without `hosts.town` (or with --old-town) everything is drawn as before.
 * build/swap.mjs puts this in place of render/levelView.ts.
 */
import * as THREE from 'three';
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
  /** Whether the place is in this picture at all. */
  Show(on: boolean): void;
};
const FIELDS = 5;
const host = () => (globalThis as { hosts?: { town?: Host } }).hosts?.town;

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
let met = false;

export const buildLevelView: typeof real.buildLevelView = (level, maxAniso, scene, look, only) => {
  const town = host();
  if (!town || only) return real.buildLevelView(level, maxAniso, scene, look, only);
  town.Begin(JSON.stringify(level), renderTime(), look ? JSON.stringify(look) : null, maxAniso, !!elsewhere.piece);
  const view = real.buildLevelView(level, maxAniso, scene, look);
  root = view.root;
  open = null;
  looked = -1;
  meshes = [];
  lods = [];
  gone = 0;
  shown = true;
  return view;
};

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
export function before(camera: THREE.Camera): void {
  met = false;
  const town = host();
  if (!town || !root) return;
  // The street props come from files, a little after the rest.
  if (looked !== root.children.length) {
    looked = root.children.length;
    if (!open || open.length) find(town);
  }
  for (const l of lods) l.update(camera);
  let n = 0;
  let same = true;
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i]!;
    if (m.visible || (m.parent as THREE.LOD).isLOD) continue;
    if (n === away.length) {
      const more = new Int32Array(n * 2 + 16);
      more.set(away);
      away = more;
    }
    if (away[n] !== i) [away[n], same] = [i, false];
    n++;
  }
  if (same && n === gone) return;
  gone = n;
  town.Hide(away, n);
}

/** Whether C# draws this and what hangs from it. */
export function held(o: THREE.Object3D): boolean {
  if (!(o as Held)._held) return false;
  met = true;
  return true;
}

/** After it: a place that is not in the picture is not drawn from C# either. */
export function after(): void {
  if (met === shown || !meshes.length) return;
  host()?.Show((shown = met));
}

/** For the log: how many things C# draws, and how many of its own it did not find here. */
export const told = (): string => `TOWN ${meshes.length} meshes from C#, ${open?.length ?? 0} things not found`;
export const missing = (): string =>
  (open ?? []).slice(0, 5).map((p) => ` (${p.index}.${p.inner}: ${p.meshes} meshes, ${p.corners} corners)`).join('');
