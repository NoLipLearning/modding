/** What compare.mjs runs beside the C#: builds the browser's own vehicle and writes down everything about it. */
import { Canvas, ORDERS, words } from '../../../packages/unity/bridge/page';
import * as THREE from 'three';
import { buildAmbulance, buildGurney } from '../../../packages/client/src/render/ambulance';
import { char } from '../../../packages/client/src/render/boomFx';
import { buildCar, setLivery, type CarParams, type CarView } from '../../../packages/client/src/render/car';
import { drawLiveryPreview } from '../../../packages/client/src/render/carLivery';
import { carGeometry, type CarType } from '../../../packages/client/src/render/carShapes';
import { createCarViews } from '../../../packages/client/src/render/carViews';
import { elsewhere } from '../../../packages/client/src/render/elsewhere';
import { buildFireEngine } from '../../../packages/client/src/render/fireEngine';
import { buildRailTruck } from '../../../packages/client/src/render/railKit';
import { liveryOf } from '../../../packages/client/src/cosmetics';
import { springs } from '../../../packages/unity/bridge/cars';
import { vehicles } from '../../../packages/unity/bridge/vehicles';

type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const g = globalThis as Any;
// What the browser builds from single boxes the Unity version has as one shape a material (`putTheirs`): those come from C#
// (models/compare.mjs lays them beside the boxes). The bodies are the browser's own.
if (g.hosts) vehicles();
const theirs = elsewhere.vehicle;
elsewhere.vehicle = (name) => (/^(cabin|trunk|dash|chassis|bed|thing)/.test(name) ? theirs!(name) : null);

const WORDY = new Set(['fillText', 'strokeText', 'fillStyle', 'strokeStyle', 'lineCap', 'lineJoin', 'shadowColor', 'globalCompositeOperation', 'font', 'textAlign', 'textBaseline', 'filter']); // prettier-ignore
/** The orders of a picture, with its words written out. */
function told(o: number[]): (number | string)[] {
  const out: (number | string)[] = [];
  for (let i = 0; i < o.length;) {
    const name = ORDERS[o[i]!]!;
    const n = o[i + 1]!;
    const a: (number | string)[] = o.slice(i + 2, i + 2 + n);
    if (name === 'drawImage') a[0] = 0;
    else if (WORDY.has(name) && n) {
      if ((a[0] as number) >= 0) a[0] = words[a[0] as number]!;
      else for (let k = 2 - (a[0] as number); k < n; k += 2) a[k] = words[a[k] as number]!;
    }
    out.push(name, ...a);
    i += 2 + n;
  }
  return out;
}

const floats = (a: ArrayLike<number>): number => g.hosts.Floats(Float32Array.from(a));
function tell(root: THREE.Object3D): string {
  root.updateMatrixWorld(true);
  const [mats, geos, pics] = [
    new Map<unknown, number>(),
    new Map<unknown, number>(),
    new Map<unknown, number>(),
  ];
  const [M, G, P, N]: Any[][] = [[], [], [], []];
  const once = (m: Map<unknown, number>, to: Any[], x: unknown, make: () => Any) => {
    let i = m.get(x);
    if (i === undefined) {
      m.set(x, (i = to.length));
      to.push({});
      to[i] = make();
    }
    return i;
  };
  const picture = (t: THREE.Texture | null | undefined): Any | null => {
    if (!t) return null;
    const pic = once(pics, P, t.source, () => {
      const c = t.image as Any;
      return { w: c.width, h: c.height, orders: told((c as Canvas).orders) };
    });
    t.updateMatrix();
    return { pic, srgb: t.colorSpace === THREE.SRGBColorSpace, sharp: t.anisotropy, flip: t.flipY, wrap: t.wrapS === THREE.ClampToEdgeWrapping, at: [...t.matrix.elements] }; // prettier-ignore
  };
  const material = (m: Any) =>
    once(mats, M, m, () => ({
      type: m.type,
      color: m.color.toArray(),
      emissive: m.emissive?.toArray() ?? null,
      k: m.emissiveIntensity ?? 1,
      map: picture(m.map),
      emissiveMap: picture(m.emissiveMap),
      ramp: m.gradientMap ? [...m.gradientMap.image.data] : null,
      opacity: m.opacity,
      transparent: m.transparent,
      side: m.side,
      blending: m.blending,
      alphaTest: m.alphaTest, // prettier-ignore
      depthWrite: m.depthWrite,
      depthTest: m.depthTest,
      vertexColors: m.vertexColors,
      flat: !!m.flatShading,
      visible: m.visible, // prettier-ignore
      offset: m.polygonOffset,
      factor: m.polygonOffsetFactor,
      units: m.polygonOffsetUnits,
      fog: m.fog !== false, // prettier-ignore
      own: Object.hasOwn(m, 'onBeforeCompile'),
    }));
  const walk = (o: Any) => {
    if (o.isLight) return;
    const n: Any = { type: o.isMesh ? 'Mesh' : 'Group', name: o.name, visible: o.visible, cast: o.castShadow, get: o.receiveShadow, order: o.renderOrder, turn: o.rotation.order, at: [...o.matrix.elements], world: [...o.matrixWorld.elements], data: o.userData }; // prettier-ignore
    if (o.isMesh) {
      n.geo = once(geos, G, o.geometry, () => ({
        at: floats(o.geometry.attributes.position.array),
        out: floats(o.geometry.attributes.normal.array),
        uv: floats(o.geometry.attributes.uv.array),
        index: o.geometry.index ? [...o.geometry.index.array] : null,
      }));
      n.mat = material(o.material);
    }
    const below = (o.children as Any[]).filter(
      (c) => !c.isLight && !(c.type === 'Object3D' && !c.children.length),
    );
    n.children = below.length;
    N.push(n);
    below.forEach(walk);
  };
  walk(root);
  return JSON.stringify({ N, M, G, P });
}

/** One way to build something and move what moves: Program.cs does the same with the same words. */
g.build = (json: string): string => {
  const s = JSON.parse(json) as Any;
  const root = new THREE.Group();
  if (s.what === 'preview') {
    const c = new Canvas();
    c.width = 320;
    c.height = 140;
    drawLiveryPreview(c as unknown as HTMLCanvasElement, liveryOf(s.id));
    return JSON.stringify(told(c.orders));
  }
  if (s.what === 'body') {
    const b = carGeometry(s.type as CarType, s.police);
    for (const set of [b.body, b.door, b.rearDoor ?? {}])
      for (const [k, geo] of Object.entries(set)) {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
        m.name = k;
        root.add(m);
      }
    for (const a of b.axles) {
      const o = new THREE.Group();
      o.name = a.key;
      o.position.set(0, a.r, a.z);
      o.add(new THREE.Group().add(new THREE.Group()));
      root.add(o);
    }
    return tell(root);
  }
  if (s.what === 'gurney') {
    const v = buildGurney(root);
    if (s.set) v.set(...(s.set as [number, boolean, boolean]));
    return tell(root);
  }
  let v: CarView | undefined;
  setLivery(s.livery ?? 'classic');
  if (s.what === 'car') v = buildCar(s.pos ?? { x: 0, y: 0, z: 0 }, s.look as CarParams, root);
  if (s.what === 'ambulance') v = buildAmbulance(root, s.plain);
  if (s.what === 'fireEngine') v = buildFireEngine(root);
  if (s.what === 'railTruck') v = buildRailTruck(root);
  if (s.what === 'road') {
    const scene = new THREE.Scene();
    const views = createCarViews(scene);
    views.apply([{ id: 'x', pos: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 0, ...s.car }] as never, 0);
    const car = scene.children[0]!.children.at(-1)!;
    // (Where it stands is up to the road; what it is made of is compared.)
    car.position.set(0, 0, 0);
    car.rotation.set(0, 0, 0);
    root.add(car);
  }
  if (s.burn) char(v!.group);
  if (s.glass !== undefined) v!.setGlass!(s.glass);
  if (s.window !== undefined) v!.setWindow!(s.window);
  if (s.doors) {
    v!.openBack!(s.doors, s.doors / 2);
    v!.openCab!(s.doors, s.doors / 3);
  }
  return tell(root);
};

// ---- the same drive (Drive.cs), picture by picture ----

let views: ReturnType<typeof createCarViews>;
let thrown: string[] = [];
let scene: THREE.Scene;
g.drive = (sprung: boolean): void => {
  if (sprung) springs(() => null);
  elsewhere.bits = {
    throw: (a: Any, b: Any, n: number, seed: number, colors: number[], out: boolean, how: Any) =>
      thrown.push([n, seed, ...colors, out, how.what, ...[a.x, a.y, a.z, b.x, b.y, b.z].map((v) => v.toFixed(3))].join(' ')), // prettier-ignore
  } as never;
  scene = new THREE.Scene();
  views = createCarViews(scene);
};
/** Everything that is seen of the cars: a line for each thing, and its numbers. */
g.picture = (cars: string, t: number): string => {
  thrown = [];
  views.apply(JSON.parse(cars), t, { x: 0, z: 0 });
  scene.updateMatrixWorld(true);
  const names: string[] = [];
  const all: number[] = [];
  const sum = (a: ArrayLike<number>) => {
    let [one, two] = [0, 0];
    for (let i = 0; i < a.length; i++) {
      one += a[i]!;
      two += a[i]! * ((i % 7) + 1);
    }
    return [a.length, one, two];
  };
  const walk = (o: Any, path: string) => {
    const l: number[] = [];
    if (!o.isMesh || o.visible) {
      l.push(...o.matrixWorld.elements);
      if (o.isLight) l.push(o.intensity);
      if (o.isInstancedMesh) l.push(o.count, ...sum(o.instanceMatrix.array.subarray(0, o.count * 16)));
      else if (o.isMesh)
        l.push(...sum(o.geometry.attributes.position.array), o.material.emissiveIntensity ?? 1);
    }
    names.push(`${path} ${o.visible} ${l.length}`);
    all.push(...l);
    if (o.visible) o.children.forEach((c: Any, i: number) => walk(c, `${path}/${i}${c.name}`));
  };
  // (Smoke and lumps of lawn are drawn by somebody else there.)
  for (const o of scene.children[0]!.children as Any[]) {
    const mine = o.isInstancedMesh ? o.renderOrder === -1 : true;
    if (mine) walk(o, o.isInstancedMesh ? 'marks' : (o.name as string));
  }
  g.numbers = g.hosts.Floats(Float32Array.from(all));
  return JSON.stringify({ names, thrown });
};
