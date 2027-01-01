/**
 * Builds the browser game's own town, or one piece of it, and writes down everything about it: every thing in the tree,
 * where it stands, its corners, its paint, the orders of every picture on it, every lamp. The C# town (Program.cs) writes
 * the same list about itself, and compare.mjs lays the two side by side.
 */
import { Canvas, ORDERS, images, words } from '../../../packages/unity/bridge/page';
import * as THREE from 'three';
import '../../../packages/unity/bridge/places';
import { decorateLevel, loadLevel } from '@ci/shared';
import { buildLevelView } from '../../../packages/client/src/render/levelView';
import { buildSet, SET_KINDS } from '../../../packages/client/src/render/setKit';
import { createFlashLights } from '../../../packages/client/src/render/lights';
import { solidsOf } from '../../../packages/client/src/render/ceilings';
import { createRoadworkView } from '../../../packages/client/src/render/roadworkView';
import { createSceneProps } from '../../../packages/client/src/render/sceneProps';
import { createSpikeStrips } from '../../../packages/client/src/render/spikeStrip';
import { NIGHT_LOOKS } from '../../../packages/client/src/render/style';
import { setTerrain } from '../../../packages/client/src/render/terrain';
import { setRenderTime } from '../../../packages/client/src/render/timeOfDay';

type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Out = { floats(list: ArrayLike<number>): [number, number] };

/** Same dice on both sides, thrown again from the start for every scene. */
let dice = 1;
// The loader of the street props asks for it (web.ts has the same for the game).
(globalThis as Any).AbortSignal ??= { any: () => ({}) };
Math.random = () => {
  dice = (dice + 0x6d2b79f5) | 0;
  let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const WORDY = new Set(['fillText', 'strokeText', 'fillStyle', 'strokeStyle', 'lineCap', 'lineJoin', 'shadowColor', 'globalCompositeOperation', 'font', 'textAlign', 'textBaseline', 'filter']); // prettier-ignore
const sum = (d: ArrayLike<number>) => {
  let h = 0;
  for (let i = 0; i < d.length; i++) h = (Math.imul(h, 31) + d[i]!) | 0;
  return h;
};
/** The orders of a picture, with its words written out. */
function told(o: number[]): (number | string)[] {
  const out: (number | string)[] = [];
  for (let i = 0; i < o.length; ) {
    const name = ORDERS[o[i]!]!;
    const n = o[i + 1]!;
    const a: (number | string)[] = o.slice(i + 2, i + 2 + n);
    if (name === 'putImageData') a[0] = sum(images[a[0] as number]!);
    else if (name === 'drawImage') a[0] = 0;
    else if (WORDY.has(name) && n) {
      if ((a[0] as number) >= 0) a[0] = words[a[0] as number]!;
      else for (let k = 2 - (a[0] as number); k < n; k += 2) a[k] = words[a[k] as number]!;
    }
    out.push(name, ...a);
    i += 2 + n;
  }
  return out;
}

function selfLight(m: Any): number[] {
  const s = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <emissivemap_fragment>' };
  try {
    m.onBeforeCompile(s, null);
  } catch {
    /* a shader nobody here needs */
  }
  const g = s.fragmentShader;
  const add = /totalEmissiveRadiance \+= (vColor|diffuseColor|vGlow)(?:\.rgb)?(?: \* (\d*\.?\d+))?/.exec(g);
  const k = add ? Number(add[2] ?? 1) : 0;
  return [/Radiance \*= vColor/.test(g) ? 1 : 0, /Radiance \*= vGlow/.test(g) ? 1 : 0, add?.[1] === 'vColor' ? k : 0, add?.[1] === 'diffuseColor' ? k : 0, add?.[1] === 'vGlow' ? 1 : 0]; // prettier-ignore
}

/** Shapes stand still: they are written down once for all the times looked at. */
let geos = new Map<THREE.BufferGeometry, number>();
let G: Any[] = [];
export function tell(root: THREE.Object3D, out: Out): string {
  root.updateMatrixWorld(true);
  const mats = new Map<THREE.Material, number>();
  const pics = new Map<unknown, number>();
  const [M, P, N]: [Any[], Any[], Any[]] = [[], [], []];
  const picture = (t: THREE.Texture | null | undefined): Any | null => {
    if (!t) return null;
    let i = pics.get(t.source);
    if (i === undefined) {
      pics.set(t.source, (i = P.length));
      const c = t.image as Any;
      P.push({ w: c.width, h: c.height, orders: c instanceof Canvas ? told(c.orders) : null, data: c.data ? sum(c.data) : null }); // prettier-ignore
    }
    if (t.matrixAutoUpdate) t.updateMatrix();
    const e = t.matrix.elements;
    return { pic: i, srgb: t.colorSpace === THREE.SRGBColorSpace, wrap: t.wrapS === THREE.RepeatWrapping, sharp: t.magFilter === THREE.NearestFilter, flip: t.flipY, laid: [e[0], e[3], e[6], e[1], e[4], e[7]] }; // prettier-ignore
  };
  const material = (m: Any): number => {
    let i = mats.get(m as THREE.Material);
    if (i !== undefined) return i;
    mats.set(m as THREE.Material, (i = M.length));
    const own = m.uniforms as Record<string, { value: Any | number }> | undefined;
    M.push({
      lit: !!m.emissive,
      c: m.color ? [m.color.r, m.color.g, m.color.b] : null,
      opacity: m.opacity,
      glow: m.emissive ? [m.emissive.r * m.emissiveIntensity, m.emissive.g * m.emissiveIntensity, m.emissive.b * m.emissiveIntensity] : [0, 0, 0], // prettier-ignore
      self: selfLight(m),
      map: picture(m.map),
      shines: picture(m.emissiveMap),
      corners: !!m.vertexColors,
      flat: !!m.flatShading,
      side: m.side,
      see: m.transparent,
      blending: m.blending,
      cut: m.alphaTest,
      deep: m.depthWrite,
      top: !m.depthTest,
      drawn: m.visible && m.colorWrite,
      near: m.polygonOffset ? [m.polygonOffsetFactor, m.polygonOffsetUnits] : [0, 0],
      fog: m.fog !== false,
      size: m.size ?? 0,
      once: !!m.stencilWrite,
      uniforms: own ? Object.fromEntries(Object.entries(own).map(([k, u]) => [k, (u.value as Any)?.toArray?.() ?? u.value])) : null, // prettier-ignore
    });
    return i;
  };
  const geometry = (g: THREE.BufferGeometry): number => {
    let i = geos.get(g);
    if (i !== undefined) return i;
    geos.set(g, (i = G.length));
    const a: Any = {};
    for (const [k, v] of Object.entries(g.attributes)) a[k] = [...out.floats(v.array as Float32Array), v.itemSize];
    G.push({ a, index: g.index ? out.floats(g.index.array) : null, groups: g.groups.map((q) => [q.start, q.count === Infinity ? -1 : q.count, q.materialIndex ?? 0]) }); // prettier-ignore
    return i;
  };
  const walk = (o: Any, path: string) => {
    const n: Any = { path, type: o.isLOD ? 'LOD' : o.isInstancedMesh ? 'InstancedMesh' : o.isMesh ? 'Mesh' : o.isLineSegments ? 'LineSegments' : o.isLine ? 'Line' : o.isPoints ? 'Points' : o.isLight ? o.type : 'Object3D', name: o.name, visible: o.visible, cast: o.castShadow, get: o.receiveShadow, order: o.renderOrder, at: [...o.matrixWorld.elements] }; // prettier-ignore
    if (o.geometry) {
      n.geo = geometry(o.geometry as THREE.BufferGeometry);
      n.mats = Array.isArray(o.material) ? o.material.map(material) : [material(o.material as Any)];
      n.many = Array.isArray(o.material);
      n.fat = !!o.customDepthMaterial;
    }
    if (o.isInstancedMesh) n.inst = { n: o.count, m: out.floats(o.instanceMatrix.array), c: o.instanceColor ? out.floats(o.instanceColor.array) : null }; // prettier-ignore
    if (o.isLOD) n.levels = o.levels.map((l: Any) => [l.distance, l.hysteresis]);
    if (o.isLight) n.light = { c: [o.color.r, o.color.g, o.color.b], k: o.intensity, d: o.distance ?? 0, decay: o.decay ?? 0, angle: o.angle ?? 0, soft: o.penumbra ?? 0, to: o.target ? [...o.target.matrixWorld.elements].slice(12, 15) : null, ground: o.groundColor ? [o.groundColor.r, o.groundColor.g, o.groundColor.b] : null }; // prettier-ignore
    N.push(n);
    (o.children as Any[]).forEach((c, i) => walk(c, `${path}/${i}`));
  };
  walk(root, '');
  return JSON.stringify({ nodes: N, geos: G, mats: M, pics: P });
}

const settle = async () => {
  for (let i = 0; i < 2000; i++) await Promise.resolve();
};
export const kinds = SET_KINDS;
/** The level as the rules hand it over: loaded, with its street dressing. */
export const levelJson = (raw: unknown): string => JSON.stringify(decorateLevel(loadLevel(raw)));

/**
 * `what`: `level:<day|dusk|night|own>[:heat|moon|rain]` at those `times`, or `set:<kind>`: just put down, a while later, and
 * if it moves also half a second and two seconds into every state (`times`) an act can put it in. Program.cs does the same.
 */
export async function build(what: string, arg: string, times: number[] | string[], out: Out): Promise<string[]> {
  dice = 1;
  [geos, G] = [new Map(), []];
  const [kind, a, look] = what.split(':');
  if (kind === 'set') {
    const s = buildSet(a!, JSON.parse(arg) as never);
    if (!s) return [];
    await settle();
    const moments: [string | undefined, number, number][] = [[undefined, 0, 0]];
    if (s.update) moments.push([undefined, 0, 3.7]);
    for (const state of times as string[]) moments.push([state, 0.5, 3.7], [state, 2, 5.2]);
    return moments.map((m) => {
      s.update?.(...m);
      // Smoke and fire change shape.
      [geos, G] = [new Map(), []];
      return tell(s.group, out);
    });
  }
  if (kind === 'small') {
    // What lies about in the street and moves: `small.json` says where everything is at each of its moments.
    const scene = new THREE.Scene();
    const level = JSON.parse(arg) as never;
    setTerrain(level);
    const [props, strips, works, lights] = [createSceneProps(scene), createSpikeStrips(scene), createRoadworkView(scene), createFlashLights(scene)];
    return (times as unknown as Any[]).map((m) => {
      props.apply(m.incident, m.events, m.t);
      strips.apply(m.strips);
      strips.setGhost(m.ghost);
      works.apply(m.works ?? undefined, m.t);
      lights.flash(m.flash, m.which);
      lights.update(0.03);
      return tell(scene, out);
    }).concat(JSON.stringify(solidsOf(level).map((b) => [b.center.x, b.center.y, b.center.z, b.half.x, b.half.y, b.half.z]))); // prettier-ignore
  }
  setRenderTime(a === 'own' ? null : (a as 'day'));
  const scene = new THREE.Scene();
  const v = buildLevelView(JSON.parse(arg) as never, 8, scene, look ? NIGHT_LOOKS[look as 'heat'] : null);
  await settle();
  return (times as number[]).map((t) => {
    v.strobe(t);
    v.applyPieces(undefined, t);
    return tell(scene, out);
  });
}
(globalThis as Any).town = { build, kinds, levelJson };
