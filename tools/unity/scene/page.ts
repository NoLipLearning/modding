/**
 * Writes down the browser game's whole scene, picture after picture, with what bridge/stage.ts made of it. Program.cs builds
 * the same scene from PaidLeave.Three and lets SceneList.cs hand it over. Only what changed is written again.
 */
import '../../../packages/unity/bridge/video';
import { views } from '../../../packages/unity/bridge/play';
import * as stage from '../../../packages/unity/bridge/stage';
import * as THREE from 'three';

type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const numbersOf = new WeakMap<object, number>();
let last = 0;
const uid = (o: object | null | undefined): number => {
  if (!o) return 0;
  let n = numbersOf.get(o);
  if (!n) numbersOf.set(o, (n = ++last));
  return n;
};
/** Everything longer than a few numbers goes in one long file: where it starts, and how many. */
let bulk: Float32Array[] = [];
let at = 0;
const floats = (a: ArrayLike<number>): [number, number] => {
  bulk.push(Float32Array.from(a));
  at += a.length;
  return [at - a.length, a.length];
};
const was = new Map<string, string>();
const put = (to: Any[], kind: string, u: number, what: Any): void => {
  const s = JSON.stringify(what);
  if (was.get(kind + u) === s) return;
  was.set(kind + u, s);
  to.push({ u, ...what });
};
const sent = new Map<number, [number, [number, number]]>();
/** A list of numbers, written again only when its version went up. */
const list = (a: Any | null | undefined): Any | null => {
  if (!a) return null;
  const v = (a.version ?? a.data?.version ?? 0) as number;
  const u = uid(a);
  let had = sent.get(u);
  if (had?.[0] !== v) {
    const plain = a.array && !a.data && (a.array instanceof Float32Array || !a.normalized);
    let all = a.array as ArrayLike<number>;
    if (!plain) {
      const to = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) to[i * a.itemSize + c] = a.getComponent(i, c); // prettier-ignore
      all = to;
    }
    sent.set(u, (had = [v, floats(all)]));
  }
  return { u, v, at: had[1], size: a.itemSize };
};
const USED = ['position', 'normal', 'uv', 'look', 'color', 'rest', 'glow', 'kind', 'pdEdge', 'pdCloth4', 'pdPaint', 'pdMask', 'skinIndex', 'bone', 'skinWeight', 'boneW']; // prettier-ignore
const rgb = (c: THREE.Color | null | undefined) => (c ? [c.r, c.g, c.b] : null);

function scene(v: NonNullable<typeof views>): Any {
  const [nodes, geos, mats, pics]: Any[][] = [[], [], [], []];
  const done = new Set<object>();
  const picture = (t: Any | null | undefined): number => {
    if (!t) return 0;
    const u = uid(t);
    if (done.has(t)) return u;
    done.add(t);
    const c = t.image as Any | null;
    put(pics!, 't', u, { from: uid(t.source), v: t.source.version, w: c?.width ?? 0, h: c?.height ?? 0, canvas: !!c && !c.data, none: !c, srgb: t.colorSpace === THREE.SRGBColorSpace, wrap: t.wrapS === THREE.RepeatWrapping, sharp: t.magFilter === THREE.NearestFilter, flip: t.flipY, auto: t.matrixAutoUpdate, m: t.matrix.elements, uv: [t.offset.x, t.offset.y, t.repeat.x, t.repeat.y, t.rotation, t.center.x, t.center.y] }); // prettier-ignore
    return u;
  };
  const material = (m: Any): number => {
    const u = uid(m);
    if (done.has(m)) return u;
    done.add(m);
    const p = m._paint as Any | undefined;
    const live = (p?.live ?? {}) as Any;
    const own = m.uniforms as Any | undefined;
    const art = !own ? 0 : own.uSting ? 3 : own.dark ? 2 : (m.fragmentShader as string).includes('0.16, 0.012') ? 1 : -1; // prettier-ignore
    const holes = (live.uHoles ?? live.holes)?.value as THREE.Vector4[] | undefined;
    const soak = !!live.pdCount;
    const n = Number((live.pdCount ?? live.dotN)?.value ?? 0);
    const spots = ((soak ? live.pdCenters : live.dotAt)?.value ?? []) as THREE.Vector4[];
    put(mats!, 'm', u, {
      art,
      c: rgb(m.color),
      glow: rgb(m.emissive),
      much: m.emissiveIntensity ?? 1,
      o: m.opacity,
      see: m.transparent,
      map: picture(m.map),
      shines: picture(m.emissiveMap),
      corners: !!m.vertexColors,
      flat: !!m.flatShading,
      side: m.side,
      blend: m.blending,
      shade: m.blending === THREE.CustomBlending && m.blendSrc === THREE.ZeroFactor,
      cut: m.alphaTest,
      deep: m.depthWrite,
      test: m.depthTest,
      off: [m.polygonOffset ? 1 : 0, m.polygonOffsetFactor, m.polygonOffsetUnits],
      fog: m.fog !== false,
      size: m.size ?? 0,
      shown: m.visible && m.colorWrite !== false,
      self: p?.key ? JSON.parse(p.key).self : null,
      dark: art === 2 ? rgb(own!.dark.value) : null,
      light: art === 2 ? rgb(own!.light.value) : null,
      sting: art === 3 ? own!.uSting.value : 0,
      body: 'uBodyLight' in live,
      person: !!p?.person,
      cloth: picture(live.uPaint?.value),
      eyes: live.eyeMotion ? live.eyeMotion.value.toArray() : null,
      bend: live.uBendA ? [live.uBendA, live.uBendB, live.uBendC, live.uToHead, live.uFromHead].flatMap((x) => x.value.toArray()) : null, // prettier-ignore
      holes: holes ? { kind: live.uHoles ? 1 : 2, n: live.uHoleN ? Number(live.uHoleN.value) : holes.length, size: live.uHoleSize?.value.toArray() ?? [0, 0, 0], at: holes.flatMap((x) => x.toArray()) } : null, // prettier-ignore
      marks: soak || live.dotN ? { kind: soak ? 1 : 2, n, down: (soak ? live.pdDown : live.dotDown).value.toArray(), scale: soak ? [0, 0, 0] : live.dotScale.value.toArray(), width: soak ? Number(live.pdWidth.value) : 0, at: spots.slice(0, n).flatMap((x) => x.toArray()), more: Array.from(((soak ? live.pdSize : live.dotAge).value as ArrayLike<number>) ?? []).slice(0, n) } : null, // prettier-ignore
    });
    return u;
  };
  const geometry = (g: Any): number => {
    const u = uid(g);
    if (done.has(g)) return u;
    done.add(g);
    const a: Any = {};
    for (const k of USED) if (g.attributes[k]) a[k] = list(g.attributes[k]);
    put(geos!, 'g', u, { a, index: list(g.index), drawn: Math.min(1e9, g.drawRange.start + g.drawRange.count), groups: g.groups.map((q: Any) => [q.start, Math.min(1e9, q.count), q.materialIndex ?? 0]) }); // prettier-ignore
    return u;
  };
  const walk = (o: Any): void => {
    const q: Any = { name: o.name, kids: o.children.map(uid), show: o.visible, cast: o.castShadow, order: o.renderOrder, world: o.matrixWorldAutoUpdate }; // prettier-ignore
    if (o.matrixAutoUpdate && !o.pivot)
      q.at = [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()];
    else q.m = [...o.matrix.elements];
    q.is = o.isLOD ? 'lod' : o.isSkinnedMesh ? 'skin' : o.isInstancedMesh ? 'many' : o.isMesh ? (o.geometry.attributes.iRow ? 'flock' : 'mesh') : o.isPoints ? 'dots' : o.isLineSegments ? 'loose' : o.isLine ? 'line' : o.isSprite ? 'sprite' : o.isLight ? o.type : ''; // prettier-ignore
    if (o.geometry) {
      q.geo = geometry(o.geometry);
      q.parts = Array.isArray(o.material);
      q.mats = (q.parts ? o.material : [o.material]).map(material);
    }
    if (q.is === 'many')
      Object.assign(q, { n: o.count, i: list(o.instanceMatrix), c: list(o.instanceColor) });
    if (q.is === 'lod') q.levels = o.levels.map((l: Any) => [uid(l.object), l.distance, l.hysteresis]);
    if (q.is === 'skin') Object.assign(q, { bones: o.skeleton.bones.map(uid), back: o.skeleton.boneInverses.flatMap((m: Any) => [...m.elements]), bind: [...o.bindMatrix.elements], loose: o.bindMode === THREE.DetachedBindMode, free: o.skeleton.bones.flatMap((b: Any) => (b.parent ? [] : [[uid(b), ...b.matrixWorld.elements]])) }); // prettier-ignore
    if (q.is === 'flock') {
      const g = o.geometry as Any;
      const t = (o.material._paint?.live.bones?.value ?? null) as Any | null;
      Object.assign(q, { n: g.instanceCount, rows: Array.from({ length: g.instanceCount }, (_, i) => g.attributes.iRow.getX(i)), v: t?.version ?? 0 }); // prettier-ignore
    }
    if (o.isLight) q.light = { c: rgb(o.color), k: o.intensity, d: o.distance ?? 0, decay: o.decay ?? 0, angle: o.angle ?? 0, soft: o.penumbra ?? 0, to: uid(o.target), ground: rgb(o.groundColor) }; // prettier-ignore
    put(nodes!, 'n', uid(o), q);
    for (const c of o.children) walk(c);
    // What a lamp points at need not hang anywhere.
    if (o.target && !o.target.parent) walk(o.target);
  };
  walk(v.scene);
  const fog = v.scene.fog as THREE.FogExp2 | null;
  return { root: uid(v.scene), nodes, geos, mats, pics, fog: fog ? [...rgb(fog.color)!, fog.density] : null };
}

(globalThis as Any).look = {
  /** Hands over what stands there now, then writes all of it down. */
  picture(clock: () => number): [string, Float32Array[], number] {
    const v = views!;
    bulk = [];
    const from = clock();
    const n = stage.handOver(v, v.camera.fov);
    const ms = clock() - from;
    const out = floats(stage.out.subarray(0, n));
    const all = { out, eye: [...v.camera.matrixWorld.elements], ...scene(v) };
    return [JSON.stringify(all), bulk, ms];
  },
};
