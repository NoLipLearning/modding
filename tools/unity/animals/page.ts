/** See compare.mjs: the same dog and raccoons, drawn by the browser's code in one engine and by the C# in the other. */
import '../../../packages/unity/bridge/page';
import '../../../packages/unity/bridge/sums';
import * as THREE from 'three';
import { loadLevel, type Level, type SimEvent } from '@ci/shared';
import { CRITTER_POSE as P } from '@ci/sim';
import { createDogView, loadDog, type DogMode } from '../../../packages/client/src/render/dogView';
import type { DogHit } from '../../../packages/client/src/render/dogFall';
import { setCarsAt, setWalls } from '../../../packages/client/src/render/offWalls';
import { flockTables } from '../../../packages/client/src/render/raccoonRig';
import { createRaccoonView } from '../../../packages/client/src/render/raccoonView';
import { groundY, setTerrain } from '../../../packages/client/src/render/terrain';
import hillside from '../../../content/levels/hillside.json';
import neighborhood from '../../../content/levels/neighborhood.json';
import house from '../../../content/levels/house.json';

declare const now: () => number;
const LEVELS: Record<string, Level> = Object.fromEntries(
  Object.entries({ hillside, neighborhood, house }).map(([k, v]) => [k, loadLevel(v)]),
);

/** The same dice in both engines. */
let dice = 1;
const rnd = (): number => {
  dice = (dice * 48271) % 2147483647;
  return dice / 2147483647;
};
const span = (a: number, b: number) => a + (b - a) * rnd();
const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;

/** Everything a picture is drawn from, by name. */
let seen = new Map<string, number[]>();
const see = (name: string, ...v: number[]) => {
  const l = seen.get(name);
  if (l) l.push(...v);
  else seen.set(name, v);
};
const spent = { pictures: 0, ms: 0 };
const timed = (what: () => void) => {
  const from = now();
  what();
  spent.ms += now() - from;
  spent.pictures++;
};

/** Pictures come at an even pace, or not at all; now and then the clock jumps or goes back (the incident video). */
const nextDt = (rough: boolean): number => {
  const r = rnd();
  if (!rough) return 1 / 60;
  return r < 0.6 ? 1 / 60 : r < 0.8 ? span(0.002, 0.05) : r < 0.9 ? span(0.05, 0.3) : r < 0.93 ? 0 : r < 0.99 ? 1 / 144 : r < 0.995 ? span(0.41, 1.2) : -span(0.1, 3); // prettier-ignore
};
const BY = ['gun', 'shotgun', 'rifle', 'beanbag', 'taser', 'punch', 'car'] as const;
const PART = ['head', 'body', 'tail', 'leg0', 'leg1', 'leg2', 'leg3'] as const;
/** A car that drives over a spot every few seconds, and one that stands beside it. */
const cars = (t: number, x: number, z: number) => {
  const d = ((t * 5) % 24) - 12;
  setCarsAt([
    { pos: { x: x + 0.4, y: 0, z: z + d }, yaw: 0, speed: 5 },
    { pos: { x: x - 2.6, y: 0, z: z + 1 }, yaw: 0.4, suv: true },
  ]);
};

const MODES: DogMode[] = ['stand', 'walk', 'sniff', 'sit', 'bark', 'pet', 'play', 'tug', 'lean', 'drool', 'shake', 'low']; // prettier-ignore
function dog(level: string, seed: number, rough: boolean, pictures: number) {
  dice = seed;
  setTerrain(LEVELS[level]!);
  setWalls(LEVELS[level]!);
  const b = LEVELS[level]!.bounds;
  const view = createDogView(new THREE.Scene());
  return () => {
    let t = 10;
    let mode: DogMode = 'stand';
    let [until, speed, turn, up] = [0, 0, 0, 0];
    const at = { x: span(b.minX, b.maxX), z: span(b.minZ, b.maxZ), yaw: 0 };
    const hit = (dead: boolean) => {
      const [y, by] = [0.35, pick(BY)];
      const e = {
        type: 'k9Hit', t: t - (rnd() < 0.8 ? 0 : 0.6), by, from: 'officer', dead, part: pick(PART),
        p: { x: at.x + span(-0.3, 0.3), y: groundY(at.x, at.z) + y + span(-0.2, 0.2), z: at.z + span(-0.3, 0.3) },
        dir: { x: span(-1, 1), y: span(-0.3, 0.1), z: span(-1, 1) }, ...(rnd() < 0.1 ? { body: true } : {}),
      } as DogHit; // prettier-ignore
      view.hit(e);
      if (by === 'shotgun')
        for (let i = 0; i < 4; i++) view.hit({ ...e, p: { ...e.p, y: e.p.y + span(-0.1, 0.1) } });
    };
    for (let i = 0; i < pictures; i++) {
      const dt = nextDt(rough);
      t += dt;
      if (t > until || (rough && rnd() < 0.002)) {
        const down = mode !== 'down' && mode !== 'dead' && rnd() < 0.3;
        mode = down ? pick(['down', 'dead'] as const) : pick(MODES);
        until = t + span(0.2, 4);
        speed = down ? span(0, 2) : pick([0, 0, 0.5, 1.2, 3, 6.5]);
        turn = pick([0, 0, 1, -2, 4]);
        up = down && rnd() < 0.3 ? 1.2 : 0;
        if (down) hit(mode === 'dead');
        if (rnd() < 0.05) [at.x, at.z] = [span(b.minX, b.maxX), span(b.minZ, b.maxZ)];
      }
      if (rnd() < 0.005) hit(false);
      up = Math.max(0, up - Math.max(0, dt) * 2);
      at.yaw += turn * Math.max(0, dt);
      at.x += Math.sin(at.yaw) * speed * Math.max(0, dt);
      at.z += Math.cos(at.yaw) * speed * Math.max(0, dt);
      cars(t, at.x, at.z);
      if (rough && rnd() < 0.002) view.clear();
      const eyes = rnd() < 0.9 ? { x: at.x + 1, z: at.z + 2 } : undefined;
      timed(() => view.update(t, mode, { ...at, ...(up ? { up } : {}) }, eyes));
      view.root.position.y += groundY(at.x, at.z);
      see('dog: place', ...view.root.position.toArray());
      see('dog: turn', ...view.root.quaternion.toArray());
      const out = new THREE.Vector3();
      see('dog: mouth', ...(view.mouth(out) ?? out.set(0, 0, 0)).toArray());
      see('dog: crown', ...(view.crown(out) ?? out.set(0, 0, 0)).toArray());
      view.root.traverse((o) => {
        const s = o as THREE.SkinnedMesh;
        if (s.isSkinnedMesh && s.castShadow) for (const n of s.skeleton.bones) see('dog: bones', ...n.matrixWorld.elements); // prettier-ignore
        if ((o as THREE.Mesh).isMesh && !s.isSkinnedMesh)
          see('dog: drool', o.visible && o.parent!.visible ? 1 : 0, ...(o.parent!.visible ? [o.scale.y, o.position.y] : [])); // prettier-ignore
      });
      see('dog: holes', ...holesOf(view.root));
    }
    view.dispose();
  };
}
/** The holes as his coat's shader gets them. */
function holesOf(root: THREE.Object3D): number[] {
  const out: number[] = [];
  root.traverse((o) => {
    const s = o as THREE.SkinnedMesh;
    if (!s.isSkinnedMesh || !s.castShadow) return;
    const p = {
      uniforms: {} as Record<string, { value: THREE.Vector4[] }>,
      vertexShader: '',
      fragmentShader: '',
    };
    (s.material as THREE.Material).onBeforeCompile(p as never, null as never);
    for (const h of p.uniforms.holes!.value) out.push(...h.toArray());
  });
  return out;
}

type One = {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pose: number;
  size: number;
  until: number;
};
const POSES = [P.sit, P.walk, P.run, P.run, P.beg, P.wind, P.leap, P.eat, P.down, P.dead, P.dead, P.burst, P.cling, P.cling + 2, 20, 21]; // prettier-ignore
const SPEED: Record<number, number> = { [P.walk]: 0.8, [P.run]: 4, [P.leap]: 3 };
/** `calm`: they only run about, sit and beg. */
function raccoons(level: string, seed: number, rough: boolean, pictures: number, calm = false) {
  dice = seed;
  setTerrain(LEVELS[level]!);
  setWalls(LEVELS[level]!);
  const b = LEVELS[level]!.bounds;
  const scene = new THREE.Scene();
  const view = createRaccoonView(scene);
  const meshes = scene.children.filter((m) => m.name === 'raccoons') as THREE.Mesh[];
  const meat = scene.children.find((m) => (m as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh;
  return () => {
    let t = 10;
    const mid = { x: span(b.minX + 5, b.maxX - 5), z: span(b.minZ + 5, b.maxZ - 5) };
    let ids = 0;
    const born = (): One => ({ id: ids++, x: mid.x + span(-6, 6), y: 0, z: mid.z + span(-6, 6), yaw: span(-3, 3), pose: P.sit, size: span(0.8, 1.25) * (rnd() < 0.2 ? -1 : 1), until: t + span(0, 2) }); // prettier-ignore
    let all = Array.from({ length: 24 }, born);
    let told = -99;
    let lists = { up: [] as number[], dead: [] as number[] };
    const cam = new THREE.Object3D();
    for (let i = 0; i < pictures; i++) {
      t += nextDt(rough);
      // The rules speak ten times a second.
      if (Math.abs(t - told) > 0.1) {
        told = t;
        for (const c of all) {
          if (t > c.until || c.until > t + 9) {
            const dead: boolean = c.pose === P.dead && rnd() < 0.8;
            if (!dead) c.pose = calm ? pick([P.sit, P.walk, P.run, P.beg]) : pick(POSES);
            c.until = t + span(0.3, 4);
            c.yaw += span(-1.5, 1.5);
          }
          const v = (SPEED[c.pose] ?? 0) * 0.1;
          c.x += Math.sin(c.yaw) * v;
          c.z += Math.cos(c.yaw) * v;
          c.y = c.pose === P.leap ? 0.4 : c.pose === P.down && rnd() < 0.1 ? 0.3 : 0;
          if (rnd() < 0.001) [c.x, c.z] = [mid.x, mid.z];
        }
        if (!calm && rnd() < 0.05) all = [...all.slice(1), born()];
        const row = (c: One) => [c.id, c.x, c.y, c.z, c.yaw, c.pose, c.size];
        lists = {
          up: all.filter((c) => c.pose !== P.dead && c.pose !== P.burst).flatMap(row),
          dead: all.filter((c) => c.pose === P.dead || c.pose === P.burst).flatMap(row),
        };
      }
      if (!calm && rnd() < 0.08) {
        const c = pick(all);
        const size = Math.abs(c.size);
        const e = {
          type: 'critterHit', t: t - (rnd() < 0.8 ? 0 : 0.7), n: rnd() < 0.05 ? ids + 3 : c.id, by: pick(BY), dead: rnd() < 0.5, size, part: rnd() < 0.1 ? undefined : pick(PART),
          p: { x: c.x + span(-0.1, 0.1), y: groundY(c.x, c.z) + 0.2 * size, z: c.z + span(-0.1, 0.1) }, dir: { x: span(-1, 1), y: 0, z: span(-1, 1) },
        } as unknown as SimEvent; // prettier-ignore
        view.hit(e);
        if (rnd() < 0.3) view.hit(e);
      }
      cam.position.set(mid.x + Math.sin(t) * 3, 1.6, mid.z + Math.cos(t) * 3);
      cam.updateMatrixWorld();
      for (const m of meshes) m.onBeforeRender(null as never, null as never, cam as never, null as never, null as never, null as never); // prettier-ignore
      cars(t, mid.x, mid.z);
      const none = rough && rnd() < 0.004;
      const on = (oi: number) => (oi === 2 ? undefined : { x: mid.x + oi + t * 0.01, y: 1.1 + groundY(mid.x + oi, mid.z), z: mid.z, yaw: t }); // prettier-ignore
      timed(() => view.apply(none ? undefined : lists, t, on));
      for (const m of meshes) {
        const g = m.geometry as THREE.InstancedBufferGeometry;
        const { data, width } = flockTables.get(m)!;
        see('raccoons: how many, in which skin', g.instanceCount, m.visible ? 1 : 0);
        for (let n = 0; n < g.instanceCount; n++) {
          const row = g.getAttribute('iRow').array[n]!;
          see('raccoons: rows', row);
          const own = Array.from(data.subarray(row * width * 4, (row + 1) * width * 4));
          see('raccoons: bones', ...own.slice(0, 32 * 12));
          see('raccoons: mood and wounds', ...own.slice(32 * 12, 32 * 12 + 4 + own[32 * 12 + 1]! * 4));
        }
      }
      see('raccoons: bits', meat.count, ...Array.from(meat.instanceMatrix.array).slice(0, meat.count * 16));
      for (const c of all) {
        const w = view.where(c.id);
        if (w) see('raccoons: where', ...w.at, w.move.length);
      }
    }
    view.dispose();
  };
}

function skins() {
  const scene = new THREE.Scene();
  const from = now();
  const view = createRaccoonView(scene);
  see('ms to grow every skin', now() - from);
  for (const m of scene.children as THREE.Mesh[]) {
    if (m.name !== 'raccoons') continue;
    const g = m.geometry;
    see('skins: corners', g.getAttribute('position').count, g.index!.count);
    see('skins: triangles', ...Array.from(g.index!.array).filter((_, i) => i % 5 === 0));
    for (const n of ['position', 'normal', 'bone', 'boneW', 'kind'])
      for (const v of g.getAttribute(n).array) see('skins: ' + n, v);
  }
  view.dispose();
}

const PLAYS: Record<string, () => () => void> = { skins: () => skins };
for (const [n, level] of Object.keys(LEVELS).entries()) {
  PLAYS[`dog, ${level}, even`] = () => dog(level, 77 + n, false, 1500);
  PLAYS[`dog, ${level}, rough`] = () => dog(level, 177 + n, true, 1500);
  PLAYS[`raccoons, ${level}, even`] = () => raccoons(level, 277 + n, false, 700);
  PLAYS[`raccoons, ${level}, rough`] = () => raccoons(level, 377 + n, true, 700);
}
PLAYS['24 raccoons that only run about'] = () => raccoons('house', 5, false, 700, true);

let ready: () => void = () => {};
Object.assign(globalThis, {
  plays: () => Object.keys(PLAYS).join('|'),
  /** Two halves: the dog's model comes in between them. */
  begin(name: string) {
    seen = new Map();
    spent.pictures = spent.ms = 0;
    ready = PLAYS[name]!();
    void loadDog();
  },
  end: () => ready(),
  names: () => [...seen.keys()].join('|'),
  list: (name: string) => Float64Array.from(seen.get(name)!),
  spent: () => `${spent.pictures}|${spent.ms}`,
});
