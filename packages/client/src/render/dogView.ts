import * as THREE from 'three';
import { dogMotion, type Want } from './k9Motion';
import { onSlope } from './animalFloor';
import { REACH_M, dogFall, type DogHit } from './dogFall';
import { createDrool } from './dogDrool';
import { dogInUnity } from './animalHost';
import { toonUnique } from './style';
import { groundY } from './terrain';

/**
 * Sergeant Biscuit, the K9: a young shepherd with one floppy ear (Eric's pick, Dec 23). One smooth skin in
 * the game's flat colours on a skeleton (`k9Motion.ts`). The view follows where the sim says the dog is,
 * with the starts, stops and corners eased, and times his paws to the ground he really covers.
 */

export type DogMode =
  | 'stand'
  | 'walk'
  | 'sniff'
  | 'sit'
  | 'bark'
  | 'pet'
  | 'play'
  | 'tug'
  | 'lean'
  | 'drool'
  | 'shake'
  | 'low'
  | 'down'
  | 'dead';

export type DogView = {
  root: THREE.Group;
  /** Puts him where the sim has him at time `t`, doing `mode`; `eyes` is who he looks at when he can. */
  update(
    t: number,
    mode: DogMode,
    at?: { x: number; z: number; yaw: number; up?: number },
    eyes?: { x: number; z: number },
  ): void;
  /** Something hit him. */
  hit(e: DogHit): void;
  /** He is gone, and so is whatever happened to him. */
  clear(): void;
  /** The spot between his ears, in the world: where a hand that pets him goes. */
  crown(out: THREE.Vector3): THREE.Vector3 | null;
  /** Where his teeth are, in the world. */
  mouth(out: THREE.Vector3): THREE.Vector3 | null;
  dispose(): void;
};

type Part = { verts: number; index: number };
type Header = { size: number; joints: Record<string, number[]>; parts: Part[] };
type Model = { head: Header; geos: THREE.BufferGeometry[] };

/** A little bigger than the sculpt, to sit right next to the game's people. */
const SIZE = 1.3;

let loading: Promise<Model | null> | null = null;
/** Reads the model once; call it early so he is ready before he is seen. */
export function loadDog(): Promise<Model | null> {
  return (loading ??= fetch(`${import.meta.env.BASE_URL}models/k9.bin`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then(readDog)
    .catch(() => {
      loading = null;
      return null;
    }));
}

export function readDog(buf: ArrayBuffer): Model {
  const n = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Header;
  let at = 4 + n;
  const start = at;
  const geos = head.parts.map(({ verts, index }) => {
    const take = <T>(make: (at: number) => T, bytes: number): T => {
      const v = make(at);
      at += bytes;
      return v;
    };
    const pos = take((o) => new Int16Array(buf, o, verts * 3), verts * 6);
    const uv = take((o) => new Int16Array(buf, o, verts * 2), verts * 4);
    const idx = take((o) => new Uint16Array(buf, o, index), index * 2);
    const nor = take((o) => new Int8Array(buf, o, verts * 3), verts * 3);
    const col = take((o) => new Uint8Array(buf, o, verts * 3), verts * 3);
    const si = take((o) => new Uint8Array(buf, o, verts * 4), verts * 4);
    const sw = take((o) => new Uint8Array(buf, o, verts * 4), verts * 4);
    at = start + Math.ceil((at - start) / 4) * 4;
    const g = new THREE.BufferGeometry();
    const f = (a: ArrayLike<number>, size: number, by: (v: number) => number) =>
      new THREE.BufferAttribute(Float32Array.from(a, by), size);
    g.setAttribute(
      'position',
      f(pos, 3, (v) => v / 32767),
    );
    g.setAttribute(
      'normal',
      f(nor, 3, (v) => v / 127),
    );
    g.setAttribute(
      'color',
      f(col, 3, (v) => (v / 255) ** 2),
    );
    g.setAttribute(
      'uv',
      f(uv, 2, (v) => v / 32767),
    );
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(si), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(sw), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
    return g;
  });
  return { head, geos };
}

/** From the head joint to his teeth. */
const MOUTH = new THREE.Vector3(0, -0.05, 0.235);

/** What his body does for each thing the sim says he is doing. */
export function wantFor(mode: DogMode, speed: number, turn: number, t: number, look: number): Want {
  const move =
    speed < 0.12 ? 'stand' : speed < 0.75 ? 'walk' : speed < 1.7 ? 'trot' : speed < 4 ? 'run' : 'sprint';
  const base = { move, speed, turn } as const;
  // Every few seconds of sitting he tips his head, one way and then the other.
  const tilt = [0, 1, 0, -1][Math.floor(t / 1.7) % 4]!;
  switch (mode) {
    case 'sniff':
      return { ...base, sniff: true, happy: 0.55 };
    case 'sit':
      return { ...base, sit: move === 'stand', tilt: tilt * 0.8, look, happy: 0.75 };
    case 'pet':
      return { ...base, sit: move === 'stand', tilt: Math.sin(t * 2.6) * 0.45, look, lookUp: 0.9, happy: 1 };
    case 'play':
      return { ...base, bow: move === 'stand' && t % 3.4 < 1.9, look, happy: 1 };
    case 'tug':
      // Front end down, back end up, shaking the cloth.
      return {
        ...base,
        bow: move === 'stand',
        lookUp: -1.6,
        tilt: Math.sin(t * 17) * 0.9 * Math.max(0, Math.sin(t * 2.3) + 0.4),
        happy: 1,
      };
    case 'lean':
      // Sat against somebody's leg (it is on his left), head up on their thigh.
      return {
        ...base,
        sit: move === 'stand',
        lean: move === 'stand' ? 1 : 0,
        look: 0.3 + Math.sin(t * 0.6) * 0.12,
        lookUp: 0.7,
        happy: 0.9,
      };
    case 'bark':
      return {
        ...base,
        sit: move === 'stand',
        look,
        lookUp: Math.max(0, Math.sin(t * 14)) * 0.8,
        happy: 0.2,
      };
    case 'drool':
      // Food: on his feet, eyes on the car and nothing else, tail going like mad.
      return { ...base, lookUp: 0.35 + Math.sin(t * 2.2) * 0.1, happy: 1.35 };
    case 'shake':
      // Getting it all out of his coat (the roll of his whole body is in `update`).
      return { ...base, lookUp: -0.5, tilt: Math.sin(t * 34) * 1.1, happy: 0.1 };
    case 'low':
      // Hiding from gunfire: down on his haunches, head low, tail still.
      return { ...base, sit: move === 'stand', lookUp: -1.6, happy: 0 };
    case 'walk':
      return { ...base, happy: 0.35 };
    default:
      return { ...base, look, happy: 0.6 };
  }
}

const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createDogView(scene?: THREE.Object3D): DogView {
  const root = new THREE.Group();
  root.name = 'k9';
  // Turned first, then tipped with the hill: `rotation.y` stays the way he faces.
  root.rotation.order = 'YXZ';
  const tip = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  scene?.add(root);
  // The flashlight blows out pale coats, so the whole dog is dimmed in the game (measured Dec 23).
  const coat = toonUnique({
    color: new THREE.Color(0.42, 0.42, 0.42),
    raw: true,
    smooth: true,
    vertexColors: true,
  });
  coat.side = THREE.DoubleSide;
  const patchTex = k9Patch();
  const patch = new THREE.MeshLambertMaterial({ map: patchTex });
  /** Dark pads close the soles of his paws, for when he is on his back. */
  const padGeo = new THREE.SphereGeometry(1, 12, 8).scale(0.033, 0.011, 0.043);
  const pad = toonUnique({ color: 0x15100e, smooth: true });
  const drool = createDrool();
  let dog: ReturnType<typeof dogMotion> | null = null;
  let fall: ReturnType<typeof dogFall> | null = null;
  let early: DogHit[] = [];
  let gone = false;
  let warm = true;
  /** In Unity his whole body is worked out there; here it is only shown. */
  const unity = dogInUnity(root, drool);
  void loadDog().then((m) => {
    if (!m || gone) return;
    dog = dogMotion(m.head.joints, m.head.size * SIZE);
    m.geos.forEach((g, i) => {
      const o = new THREE.SkinnedMesh(g, i ? patch : coat);
      o.castShadow = !i;
      o.frustumCulled = false;
      dog!.body.add(o);
      o.bind(dog!.skeleton, new THREE.Matrix4());
    });
    fall = dogFall(m.head.joints, dog, m.head.size * SIZE, m.geos[0]!);
    fall.paint(coat);
    unity?.wear(m, m.head.size * SIZE, dog.bone, fall.spots);
    for (const e of early) (unity ?? fall).hit(e);
    early = [];
    for (const n of ['fcL', 'fcR', 'hdL', 'hdR']) {
      const o = new THREE.Mesh(padGeo, pad);
      o.position.set(0, n[0] === 'f' ? -0.026 : -0.03, 0.022);
      dog.bone[n]!.add(o);
    }
    dog.bone.head!.add(drool.root);
    root.add(dog.root);
    warm = true;
  });
  let last = NaN;
  /** How long he has been shaking himself. */
  let shaken = 0;
  const p = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, vyaw: 0, up: 0 };
  return {
    root,
    update(t, mode, at = { x: root.position.x, z: root.position.z, yaw: root.rotation.y }, eyes) {
      if (unity) return unity.update(t, mode, at, eyes);
      const dt = t - last;
      last = t;
      const far = Math.hypot(at.x - p.x, at.z - p.z);
      // First sight, a rewind or a jump in time: put him there, settled into what he is doing.
      const jump = !(dt >= 0 && dt < 0.4) || far > 4 || warm;
      if (jump) Object.assign(p, { x: at.x, z: at.z, vx: 0, vz: 0, yaw: at.yaw, vyaw: 0 });
      p.up = at.up ?? 0;
      const n = jump ? 0 : Math.max(1, Math.ceil(dt * 120)),
        h = n ? dt / n : 0;
      for (let i = 0; i < n; i++) {
        // Thrown about he is where the rules have him, or he would trail behind the car he lies on.
        const w = mode === 'down' || mode === 'dead' ? 40 : 9,
          wy = 7;
        p.vx += (w * w * (at.x - p.x) - 2 * w * p.vx) * h;
        p.vz += (w * w * (at.z - p.z) - 2 * w * p.vz) * h;
        p.vyaw += (wy * wy * angle(at.yaw - p.yaw) - 2 * wy * p.vyaw) * h;
        p.x += p.vx * h;
        p.z += p.vz * h;
        p.yaw += p.vyaw * h;
      }
      // The caller lifts him by the ground at `at`; he is drawn a step behind it, on the ground that is there.
      const lifted = groundY(at.x, at.z);
      root.position.set(p.x, groundY(p.x, p.z) - lifted, p.z);
      root.quaternion.setFromAxisAngle(UP, p.yaw).premultiply(onSlope(tip, p.x, p.z, REACH_M));
      // From his nose to his tail and back: slow to start, a blur in the middle, and done.
      shaken = mode === 'shake' ? shaken + (jump ? 0 : dt) : 0;
      const shake = Math.sin(Math.PI * Math.min(1, Math.max(0, (shaken - 0.45) / 1.0)));
      if (!dog || !fall) return;
      const down = mode === 'down' || mode === 'dead';
      const still = fall.before(t, down, p, jump);
      const speed = Math.max(0, p.vx * Math.sin(p.yaw) + p.vz * Math.cos(p.yaw));
      const look = eyes
        ? Math.max(-0.9, Math.min(0.9, angle(Math.atan2(eyes.x - p.x, eyes.z - p.z) - p.yaw)))
        : 0;
      drool.update(t, mode === 'drool');
      const want = wantFor(mode, speed, Math.max(-1, Math.min(1, p.vyaw * 0.35)), t, look);
      want.hurt = fall.lame();
      if (still) void 0;
      else if (jump) for (let i = 0; i < 30; i++) dog.step(0.05, want);
      else if (dt > 0) dog.step(dt, want);
      warm = false;
      fall.after(t, jump ? 0 : dt, p, down);
      if (!fall.lying) root.rotateZ(Math.sin(t * 34) * 0.62 * shake);
      if (fall.lying) {
        root.position.set(fall.from.x, groundY(fall.from.x, fall.from.z) - lifted, fall.from.z);
        root.rotation.set(0, 0, 0);
      }
    },
    hit(e) {
      if (fall) (unity ?? fall).hit(e);
      else early.push(e);
    },
    clear() {
      early = [];
      if (unity) return unity.clear();
      fall?.clear();
      warm = true;
    },
    crown(out) {
      const { head, ear } = dog?.bone ?? {};
      if (!head || !ear || !root.visible || (unity ?? fall)?.lying) return null;
      root.updateWorldMatrix(true, true);
      head.worldToLocal(ear.getWorldPosition(out)).setX(0);
      return head.localToWorld(out);
    },
    mouth(out) {
      const head = dog?.bone.head;
      if (!head) return null;
      root.updateWorldMatrix(true, true);
      return head.localToWorld(out.copy(MOUTH));
    },
    dispose() {
      gone = true;
      unity?.dispose();
      root.removeFromParent();
      coat.dispose();
      patch.dispose();
      pad.dispose();
      padGeo.dispose();
      patchTex.dispose();
      drool.dispose();
      dog?.skeleton.dispose();
    },
  };
}

/** The vest patch: white "K9" on navy, drawn once. */
export function k9Patch(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#16223f';
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = '#d8c060';
  g.lineWidth = 4;
  g.strokeRect(4, 4, 120, 56);
  g.fillStyle = '#ffffff';
  g.font = 'bold 42px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('K9', 64, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
