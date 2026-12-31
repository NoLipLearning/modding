/**
 * The police dog and the raccoons in Unity: their whole bodies are worked out in C# (`AnimalMotion.cs` and the
 * folder `Animals`), with one call a picture for the dog and one for all the raccoons together. This hands over what
 * the rules say, the ground, the walls and the cars, and puts the answer on the models. In a browser there is no such
 * host: everything here is undefined then, and the code beside it does the work as ever.
 */
import { CRITTER_POSE, CRITTER_STRIDE } from '@ci/sim';
import * as THREE from 'three';
import type { createDrool } from './dogDrool';
import type { DogHit } from './dogFall';
import type { DogMode } from './dogView';
import { carsNow, wallsNow } from './offWalls';
import { B, type Joints, type Look } from './raccoonMesh';
import type { MoveName, createRaccoonFlock } from './raccoonRig';
import type { Perch, RaccoonView } from './raccoonView';
import { hillsNow } from './terrain';
import { viewPass } from './viewPass';

/** What to do, in the order of `AnimalMotion.Op`. */
const OP = {
  level: 0, walls: 1, dogModel: 2, newDog: 3, wearDog: 4, dog: 5, hitDog: 6, clearDog: 7, dropDog: 8,
  newPack: 9, pack: 10, hitRaccoon: 11, dropPack: 12, grow: 13, grown: 14,
} as const; // prettier-ignore
/** In the order of the C# enums `Blow`, `Part`, `DogBody.Mode` and `Act`. */
const BLOWS = ['gun', 'shotgun', 'rifle', 'beanbag', 'taser', 'punch', 'car'];
const PARTS = ['head', 'body', 'tail', 'leg0', 'leg1', 'leg2', 'leg3'];
const MODES: DogMode[] = [
  'stand', 'walk', 'sniff', 'sit', 'bark', 'pet', 'play', 'tug', 'lean', 'drool', 'shake', 'low', 'down', 'dead',
]; // prettier-ignore
const ACTS: MoveName[] = ['sniff', 'go', 'charge', 'beg', 'praise', 'bow', 'eat', 'threat', 'crouch', 'leap'];
/** The K9's joints in the order of the C# class `Dog`. */
const JOINTS = [
  'pelvis', 'spine', 'chest', 'neck', 'head', 'ear', 't0', 't1', 't2', 't3', 'eyeL', 'eyeR',
  'faL', 'fbL', 'fcL', 'faR', 'fbR', 'fcR', 'haL', 'hbL', 'hcL', 'hdL', 'haR', 'hbR', 'hcR', 'hdR',
]; // prettier-ignore
/** Every raccoon there is room for, all of them moving. */
const ROOM = 74_000;
const pass = viewPass('animals', ROOM);

/** Hands over a long list once. */
const send = (op: number, list: readonly number[]): Float64Array => {
  const p = viewPass('animals', Math.max(16, list.length))!;
  p.data.set(list);
  return p.run(op, list.length, 16);
};

let hills: unknown = null;
let walls: unknown = null;
/** The ground, when it is another level's; the walls only once something falls near them. */
function sendGround(falls: boolean): void {
  const l = hillsNow();
  if (l !== hills) {
    hills = l;
    const area = (a: { minX: number; maxX: number; minZ: number; maxZ: number }) => [a.minX, a.maxX, a.minZ, a.maxZ]; // prettier-ignore
    const none = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
    const edges = (kind: string) =>
      (l?.edges ?? []).flatMap((e) => (e.kind === kind && e.area ? [e.area] : []));
    const [water, piers] = [edges('water'), edges('pier')];
    const t = l?.terrain;
    send(
      OP.level,
      l
        ? [
            1,
            l.roof ? 1 : 0,
            ...area(l.roof?.area ?? none),
            l.roof?.drop ?? 0,
            water.length,
            ...water.flatMap(area),
            piers.length,
            ...piers.flatMap(area),
            l.hills?.length ?? 0,
            ...(l.hills ?? []).flatMap((k) => [k.x, k.z, k.rx, k.rz, k.h]),
            t ? t.heights[0]!.length : 0,
            t ? t.heights.length : 0,
            t?.at.x ?? 0,
            t?.at.z ?? 0,
            t?.cell ?? 1,
            ...(t?.heights.flat() ?? []),
          ]
        : [0],
    );
  }
  const w = wallsNow();
  if (!falls || w === walls) return;
  walls = w;
  const boxes = new Map<unknown, number>();
  const all: number[] = [];
  const squares: number[] = [];
  let count = 0;
  for (const [key, list] of w) {
    const here: number[] = [];
    for (const s of list) {
      if (s.car || s.glass) continue;
      let n = boxes.get(s);
      if (n === undefined) {
        boxes.set(s, (n = boxes.size));
        for (const v of [s.x, s.y, s.z, s.hx, s.hy, s.hz]) all.push(v);
      }
      here.push(n);
    }
    if (!here.length) continue;
    count++;
    squares.push(key, here.length);
    for (const n of here) squares.push(n);
  }
  send(OP.walls, [boxes.size].concat(all, count, squares));
}

/** The cars of this picture, for whatever falls on or under one. Answers where the next number goes. */
function putCars(d: Float64Array, i: number, falls: boolean): number {
  const cars = falls ? carsNow() : [];
  d[i++] = cars.length;
  for (const c of cars) {
    for (const v of [c.x, c.z, c.yaw, c.speed, c.low, c.high, c.long, c.line.length]) d[i++] = v;
    for (const [z, y] of c.line) {
      d[i++] = z;
      d[i++] = y;
    }
  }
  return i;
}

type Blow = Pick<DogHit, 't' | 'p' | 'dir' | 'by' | 'dead' | 'body'> & { part?: string };
const blow = (e: Blow): number[] => [
  e.t, e.p.x, e.p.y, e.p.z, e.dir.x, e.dir.y, e.dir.z,
  BLOWS.indexOf(e.by), PARTS.indexOf(e.part ?? 'body'), e.dead ? 1 : 0, e.body ? 1 : 0,
]; // prettier-ignore

type Model = { head: { joints: Record<string, number[]> }; geos: THREE.BufferGeometry[] };
let modelSent: unknown = null;
/** His skin and joints: once, however many views of him there are. */
function sendModel(m: Model, size: number): void {
  if (modelSent === m) return;
  modelSent = m;
  const g = m.geos[0]!;
  const [pos, si, sw] = [
    g.getAttribute('position'),
    g.getAttribute('skinIndex'),
    g.getAttribute('skinWeight'),
  ];
  const index = Object.keys(m.head.joints).map((n) => JOINTS.indexOf(n));
  const list = [pos.count, size, ...JOINTS.flatMap((n) => m.head.joints[n]!)];
  for (let i = 0; i < pos.count; i++) list.push(pos.getX(i), pos.getY(i), pos.getZ(i));
  for (let i = 0; i < pos.count; i++)
    for (let k = 0; k < 4; k++) list.push(index[si.getComponent(i, k)] ?? 0);
  for (let i = 0; i < pos.count; i++) for (let k = 0; k < 4; k++) list.push(sw.getComponent(i, k));
  send(OP.dogModel, list);
}

/** The K9 (`dogView.ts`). */
export function dogInUnity(root: THREE.Object3D, drool: ReturnType<typeof createDrool>) {
  if (!pass) return undefined;
  const id = send(OP.newDog, [0])[0]!;
  const d = pass.data;
  let bones: THREE.Object3D[] = [];
  let spots: THREE.Vector4[] = [];
  let lying = false;
  let clean = true;
  return {
    get lying() {
      return lying;
    },
    wear(m: Model, size: number, bone: Record<string, THREE.Object3D>, holes: THREE.Vector4[]) {
      sendModel(m, size);
      send(OP.wearDog, [id]);
      bones = JOINTS.map((n) => bone[n]!);
      spots = holes;
    },
    update(
      t: number,
      mode: DogMode,
      at: { x: number; z: number; yaw: number; up?: number },
      eyes?: { x: number; z: number },
    ): void {
      clean = false;
      const falls = lying || mode === 'down' || mode === 'dead';
      sendGround(falls);
      d[0] = id;
      d[1] = t;
      d[2] = MODES.indexOf(mode);
      d[3] = at.x;
      d[4] = at.z;
      d[5] = at.yaw;
      d[6] = at.up ?? 0;
      d[7] = eyes ? 1 : 0;
      d[8] = eyes?.x ?? 0;
      d[9] = eyes?.z ?? 0;
      pass.run(OP.dog, putCars(d, 10, falls), d.length);
      root.position.fromArray(d, 0);
      root.quaternion.fromArray(d, 3);
      if (!bones.length) return;
      const was = lying;
      lying = d[7] === 1;
      let i = 9;
      for (const s of spots) {
        s.fromArray(d, i);
        i += 4;
      }
      drool.put(d, i);
      i += 8;
      bones.forEach((b, n) => {
        if (lying) {
          b.matrix.fromArray(d, i + bones.length * 7 + n * 16);
          b.matrixAutoUpdate = false;
          b.matrixWorldNeedsUpdate = true;
          return;
        }
        if (was) b.matrixAutoUpdate = true;
        b.position.fromArray(d, i + n * 7);
        b.quaternion.fromArray(d, i + n * 7 + 3);
        if (n === 10 || n === 11) b.scale.y = d[8]!;
      });
    },
    hit(e: DogHit): void {
      clean = false;
      root.updateWorldMatrix(true, false);
      send(OP.hitDog, [id, ...blow(e), ...root.matrixWorld.elements]);
    },
    /** Called in every picture without him. */
    clear(): void {
      if (clean) return;
      clean = true;
      lying = false;
      for (const b of bones) b.matrixAutoUpdate = true;
      send(OP.clearDog, [id]);
    },
    dispose: () => void send(OP.dropDog, [id]),
  };
}

type Flock = ReturnType<typeof createRaccoonFlock>;
type Hit = Parameters<RaccoonView['hit']>[0] & { type: 'critterHit' };
const lookOf = (k: Look) => [k.head, k.belly, k.leg, k.snout, k.ear, k.eye, k.long];

/** All the raccoons of a call (`raccoonView.ts`). */
export function raccoonsInUnity(
  flocks: readonly Flock[],
  meat: THREE.InstancedMesh,
  eye: THREE.Vector3,
): (Omit<RaccoonView, 'hit'> & { hit(e: Hit): void }) | undefined {
  if (!pass) return undefined;
  const list: number[] = [flocks.length];
  for (const { joints: j, coarse } of flocks) {
    const { position: p, kind, bone } = coarse.attributes;
    list.push(...lookOf(j.look), ...j.at.flat(), ...j.headC, p!.count);
    // The joint that moves a corner most comes first.
    for (let i = 0; i < p!.count; i++)
      list.push(p!.getX(i), p!.getY(i), p!.getZ(i), kind!.getX(i), bone!.getX(i));
  }
  const id = send(OP.newPack, list)[0]!;
  const d = pass.data;
  const seen = new Map<number, { at: number[]; move: MoveName; pass: number }>();
  const size = flocks[0]!.size;
  let n = 0;
  let falling = false;
  let clean = false;
  return {
    apply(c, t, on) {
      if (!c && clean) return;
      clean = !c;
      const lists: (readonly number[])[] = c ? [c.up, c.dead] : [];
      let i = 27;
      let falls = falling;
      d.fill(0, 6, 26);
      for (const list of lists)
        for (let k = 0; k + CRITTER_STRIDE <= list.length; k += CRITTER_STRIDE) {
          for (let q = 0; q < CRITTER_STRIDE; q++) d[i++] = list[k + q]!;
          const pose = list[k + 5]!;
          if (pose === CRITTER_POSE.dead || pose === CRITTER_POSE.down) falls = true;
          const oi = pose - CRITTER_POSE.cling;
          if (oi < 0 || oi > 3 || d[6 + oi * 5]) continue;
          const p: Perch | undefined = on?.(oi);
          if (p) d.set([1, p.x, p.y, p.z, p.yaw], 6 + oi * 5);
        }
      sendGround(falls);
      d[0] = id;
      d[1] = t;
      eye.toArray(d, 2);
      d[5] = c ? 1 : 0;
      d[26] = i - 27;
      pass.run(OP.pack, putCars(d, i, falls), d.length);

      n++;
      const count = d[0]!;
      const bits = d[1]!;
      falling = d[2]! > 0;
      let row = 3 + count * 10;
      const fresh = flocks.map(() => false);
      for (const f of flocks) f.none();
      for (let k = 3; k < 3 + count * 10; k += 10) {
        const kind = d[k + 1]!;
        const changed = d[k + 4] === 1;
        flocks[kind]!.one(d[k + 2]!, d[k + 3]!, changed ? d.subarray(row, row + size) : undefined);
        if (changed) {
          row += size;
          fresh[kind] = true;
        }
        let s = seen.get(d[k]!);
        if (!s) seen.set(d[k]!, (s = { at: [0, 0, 0, 0], move: 'sniff', pass: n }));
        s.pass = n;
        for (let q = 0; q < 4; q++) s.at[q] = d[k + 5 + q]!;
        s.move = ACTS[d[k + 9]!]!;
      }
      for (const [k, s] of seen) if (s.pass !== n) seen.delete(k);
      flocks.forEach((f, k) => f.shown(fresh[k]!));
      if (bits) meat.instanceMatrix.array.set(d.subarray(row, row + bits * 16));
      meat.count = bits;
      meat.visible = bits > 0;
      meat.instanceMatrix.needsUpdate = true;
    },
    hit(e) {
      clean = false;
      send(OP.hitRaccoon, [id, e.n, e.size, ...blow(e)]);
    },
    where: (k) => seen.get(k),
    dispose: () => void send(OP.dropPack, [id]),
  };
}

/** One raccoon's skin, corner for corner what `raccoonMesh.ts` makes. */
export function grownInUnity(j: Joints, fine: number): THREE.BufferGeometry | undefined {
  if (!pass) return undefined;
  const d = pass.data;
  d.set([...lookOf(j.look), fine, ...j.at[B.eyeL]!, ...j.at[B.eyeR]!]);
  pass.run(OP.grow, 14, d.length);
  const [corners, tris] = [d[0]!, d[1]!];
  j.at[B.eyeL] = [d[2]!, d[3]!, d[4]!];
  j.at[B.eyeR] = [d[5]!, d[6]!, d[7]!];
  const list = (what: number, count: number): number[] => {
    const out: number[] = [];
    while (out.length < count) {
      const many = Math.min(d.length, count - out.length);
      d.set([what, out.length, many]);
      pass.run(OP.grown, 3, d.length);
      for (let i = 0; i < many; i++) out.push(d[i]!);
    }
    return out;
  };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list(0, corners * 3), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(list(1, corners * 3), 3));
  g.setAttribute('bone', new THREE.Uint8BufferAttribute(list(2, corners * 4), 4));
  g.setAttribute('boneW', new THREE.Float32BufferAttribute(list(3, corners * 4), 4));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(list(4, corners), 1));
  g.setIndex(list(5, tris));
  return g;
}
