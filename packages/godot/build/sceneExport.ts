// Runs inside the browser game (served by vite): turns what is on the screen into plain 3D files for Godot.
// Everything that hangs together is glued into one mesh per material, so Godot has little to draw.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

type Key = { mat: THREE.Material; geos: THREE.BufferGeometry[] };
const seen = (o: THREE.Object3D, root: THREE.Object3D): boolean => {
  for (let p: THREE.Object3D | null = o; p && p !== root; p = p.parent) if (!p.visible) return false;
  return true;
};

/** A copy of the material that the file format knows: colour, picture, glow, see-through. */
function plain(m: any, vc: boolean): THREE.Material {
  const lit = !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial;
  const out: any = lit ? new THREE.MeshStandardMaterial() : new THREE.MeshBasicMaterial();
  if (m.color) out.color.copy(m.color);
  out.map = m.map ?? null;
  out.vertexColors = vc;
  out.transparent = !!m.transparent;
  out.opacity = m.opacity ?? 1;
  out.side = m.side;
  if (m.alphaTest) out.alphaTest = m.alphaTest;
  if (lit) {
    out.roughness = 1;
    out.metalness = 0;
    if (m.emissive) {
      out.emissive.copy(m.emissive);
      out.emissiveIntensity = m.emissiveIntensity ?? 1;
      out.emissiveMap = m.emissiveMap ?? null;
    }
  }
  // How it adds up: Godot reads this back off the name.
  out.name = `${lit ? 'lit' : 'raw'}${m.blending === THREE.AdditiveBlending ? '_add' : ''}${m.transparent ? '_alpha' : ''}`;
  return out;
}

function glue(root: THREE.Object3D, skip: Set<THREE.Object3D>): THREE.Group {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert();
  const by = new Map<string, Key>();
  const walk = (o: THREE.Object3D): void => {
    if (skip.has(o) && o !== root) return;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && seen(o, root)) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const g0 = mesh.geometry;
      if (!(mats[0] as THREE.ShaderMaterial).isShaderMaterial && g0?.attributes.position) {
        const copies = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1;
        const groups = mats.length > 1 ? g0.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
        for (const gr of groups) {
          const m = mats[gr.materialIndex ?? 0] as any;
          if (!m || m.visible === false || (m.transparent && m.opacity <= 0.001)) continue;
          for (let i = 0; i < copies; i++) {
            const mx = inv.clone().multiply(o.matrixWorld);
            const inst = o as THREE.InstancedMesh;
            let tint: THREE.Color | null = null;
            if (copies > 1 || inst.isInstancedMesh) {
              const im = new THREE.Matrix4();
              inst.getMatrixAt(i, im);
              mx.multiply(im);
              if (inst.instanceColor) inst.getColorAt(i, (tint = new THREE.Color()));
            }
            const src = g0.index ? g0.toNonIndexed() : g0;
            const total = src.attributes.position!.count;
            const from = Math.min(gr.start, total);
            const n = Math.min(gr.count, total - from, g0.drawRange.count);
            if (n <= 0) continue;
            const g = new THREE.BufferGeometry();
            const cut = (name: string, size: number, fill: number) => {
              const a = src.attributes[name];
              const arr = new Float32Array(n * size).fill(fill);
              if (a)
                for (let v = 0; v < n; v++)
                  for (let c = 0; c < size; c++) arr[v * size + c] = a.getComponent(from + v, c) ?? fill;
              g.setAttribute(name, new THREE.BufferAttribute(arr, size));
            };
            cut('position', 3, 0);
            cut('normal', 3, 0);
            cut('uv', 2, 0);
            const colours = m.vertexColors ? src.attributes.color : undefined;
            const arr = new Float32Array(n * 3).fill(1);
            for (let v = 0; v < n; v++)
              for (let c = 0; c < 3; c++)
                arr[v * 3 + c] =
                  (colours ? colours.getComponent(from + v, c) : 1) * (tint ? tint.toArray()[c]! : 1);
            g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
            g.applyMatrix4(mx);
            if (mx.determinant() < 0) {
              for (const a of Object.values(g.attributes) as THREE.BufferAttribute[])
                for (let v = 0; v + 2 < n; v += 3)
                  for (let c = 0; c < a.itemSize; c++) {
                    const t = a.getComponent(v + 1, c);
                    a.setComponent(v + 1, c, a.getComponent(v + 2, c));
                    a.setComponent(v + 2, c, t);
                  }
            }
            const key = [
              m.type,
              m.color?.getHex(),
              m.map?.uuid,
              m.map && m.map.repeat.toArray(),
              m.emissive?.getHex(),
              m.emissiveIntensity,
              m.transparent,
              m.opacity,
              m.side,
              m.blending,
            ].join('|');
            const slot = by.get(key) ?? { mat: plain(m, true), geos: [] };
            if (m.map) {
              // The picture's own tiling goes into the corners, which every engine reads the same way.
              m.map.updateMatrix();
              const uv = g.attributes.uv as THREE.BufferAttribute;
              const p = new THREE.Vector2();
              for (let v = 0; v < uv.count; v++) {
                p.fromBufferAttribute(uv, v).applyMatrix3(m.map.matrix);
                uv.setXY(v, p.x, p.y);
              }
            }
            slot.geos.push(g);
            by.set(key, slot);
          }
        }
      }
    }
    for (const c of o.children) if (c.visible) walk(c);
  };
  walk(root);
  const out = new THREE.Group();
  for (const { mat, geos } of by.values()) {
    const n = geos.reduce((s, g) => s + g.attributes.position!.count, 0);
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
      ['color', 3],
    ] as const) {
      const all = new Float32Array(n * size);
      let at = 0;
      for (const one of geos) {
        all.set(one.attributes[name]!.array as Float32Array, at);
        at += one.attributes[name]!.array.length;
      }
      g.setAttribute(name, new THREE.BufferAttribute(all, size));
    }
    const map = (mat as any).map as THREE.Texture | null;
    if (map) {
      const own = map.clone();
      own.repeat.set(1, 1);
      own.offset.set(0, 0);
      own.rotation = 0;
      own.matrixAutoUpdate = true;
      (mat as any).map = own;
    }
    out.add(new THREE.Mesh(mergeVertices(g, 1e-4), mat));
  }
  return out;
}

async function file(root: THREE.Object3D): Promise<string> {
  const buf = (await new GLTFExporter().parseAsync(root, { binary: true })) as ArrayBuffer;
  let s = '';
  const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

const named = (name: string, g: THREE.Object3D): THREE.Object3D => ((g.name = name), g);
const near = (o: THREE.Object3D, x: number, z: number) =>
  Math.hypot(o.position.x - x, o.position.z - z) < 0.3;

/** The place without the two cars, and its lamps. */
export async function street(scene: THREE.Scene, cars: [number, number][]) {
  const level = scene.children.find((c) => c.name.startsWith('level:'))!;
  const skip = new Set(
    level.children.filter((c) => c.type === 'Group' && cars.some(([x, z]) => near(c, x, z))),
  );
  const lamps: unknown[] = [];
  const v = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  level.traverse((o: any) => {
    if (!o.isLight || o.intensity <= 0) return;
    o.getWorldPosition(v);
    lamps.push({
      type: o.type,
      pos: v.toArray(),
      color: o.color.getHex(),
      ground: o.groundColor?.getHex(),
      intensity: o.intensity,
      distance: o.distance,
      decay: o.decay,
    });
  });
  const fog = scene.fog as THREE.FogExp2;
  return {
    glb: await file(glue(level, skip)),
    lamps,
    fog: { color: fog.color.getHex(), density: fog.density },
  };
}

/** A car at x, z: the shell, and its driver's door on its own hinge. */
export async function car(scene: THREE.Scene, x: number, z: number) {
  const level = scene.children.find((c) => c.name.startsWith('level:'))!;
  const root = level.children.find((c) => c.type === 'Group' && near(c, x, z))!;
  const door = root.children.filter(
    (c) =>
      c.type === 'Group' &&
      !c.name &&
      c.children.length &&
      Math.abs(c.position.x) > 0.8 &&
      c.position.z > 0.5,
  )[0];
  const out = new THREE.Group();
  out.add(named('shell', glue(root, new Set(door ? [door] : []))));
  if (door) {
    const d = named('door', glue(door, new Set()));
    d.position.copy(door.position);
    out.add(d);
  }
  return file(out);
}

/** A person in pieces, one for every joint, each around its own joint. */
export async function person(root: THREE.Object3D) {
  const kids = (o: THREE.Object3D) => o.children.filter((c) => c.type === 'Group');
  const side = (o: THREE.Object3D[], s: number) => o.find((c) => c.position.x * s > 0.05)!;
  const hips = kids(root)[0]!;
  const spine = kids(hips).find((c) => Math.abs(c.position.x) < 0.02)!;
  const joints: Record<string, THREE.Object3D> = {
    hips,
    spine,
    neck: kids(spine).find((c) => Math.abs(c.position.x) < 0.02)!,
  };
  for (const [s, n] of [
    [1, 'L'],
    [-1, 'R'],
  ] as const) {
    joints['shoulder' + n] = side(kids(spine), s);
    joints['elbow' + n] = kids(joints['shoulder' + n]!)[0]!;
    joints['hand' + n] = kids(joints['elbow' + n]!)[0]!;
    joints['hip' + n] = side(kids(hips), s);
    joints['knee' + n] = kids(joints['hip' + n]!)[0]!;
  }
  const all = new Set(Object.values(joints));
  const out = new THREE.Group();
  for (const [name, j] of Object.entries(joints)) out.add(named(name, glue(j, all)));
  return file(out);
}

/** What the officer holds, as the chest camera sees it. */
export async function inHand(camera: THREE.Object3D) {
  return file(glue(camera, new Set()));
}
