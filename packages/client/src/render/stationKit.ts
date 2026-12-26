import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { litLevel } from './timeOfDay';
import { toon, toonUnique } from './style';

/**
 * What the police station is built with. Every shape of one part of the building goes into one draw, every
 * sign into one picture, and everything that shines into a third. The station's lamps are always on, so the
 * rooms carry a little light of their own by day and by night: a real lamp would slow the whole town.
 */
export type V3 = readonly [number, number, number];
export type Pen = CanvasRenderingContext2D;
export type Draw = (x: Pen, w: number, h: number) => void;

export const H = Math.PI / 2;
export const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
export const HEAVY = '"Arial Black", Impact, sans-serif';
export const PLAIN = 'Arial, Helvetica, sans-serif';
export const HAND = '"Marker Felt", "Comic Sans MS", "Chalkboard SE", cursive';

/** The same small spread every time for the same thing. */
export const wob = (i: number, k = 0): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Adds `k` of a material's own colour as light, whatever the time of day (`dimLit` can't turn it off). */
export function selfLit(m: THREE.MeshToonMaterial, k: number): THREE.MeshToonMaterial {
  const from = m.vertexColors ? 'vColor.rgb' : 'diffuseColor.rgb';
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n  totalEmissiveRadiance += ${from} * ${k.toFixed(3)};`,
    );
  };
  m.customProgramCacheKey = () => `selfLit:${from}:${k}`;
  return m;
}

const paints = new Map<number, THREE.Material>();
function lampPaint(k: number): THREE.Material {
  let m = paints.get(k);
  if (!m) {
    const made = toonUnique({ color: 0xffffff, raw: true });
    made.vertexColors = true;
    paints.set(k, (m = selfLit(made, k)));
  }
  return m;
}
let glowing: THREE.Material | undefined;

/** Words centred in a box, as big as fits, one line under the other. */
export function words(
  x: Pen,
  text: string,
  [l, t, w, h]: readonly [number, number, number, number],
  color: string,
  face = HEAVY,
  weight = 900,
): void {
  const lines = text.split('\n');
  let size = (h / lines.length) * 0.86;
  x.font = `${weight} ${size}px ${face}`;
  const widest = Math.max(...lines.map((s) => x.measureText(s).width));
  if (widest > w) size *= w / widest;
  x.font = `${weight} ${size}px ${face}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = color;
  const step = Math.min(h / lines.length, size * 1.2);
  lines.forEach((s, i) => x.fillText(s, l + w / 2, t + h / 2 + (i - (lines.length - 1) / 2) * step));
}
export const fill = (x: Pen, w: number, h: number, hex: number) => {
  x.fillStyle = css(hex);
  x.fillRect(0, 0, w, h);
};
/** A sheet of office paper with something typed or scrawled on it. */
export const paper =
  (text: string, ink = 0x22242c, face = HEAVY, back = 0xf6f3ea): Draw =>
  (x, w, h) => {
    fill(x, w, h, back);
    words(x, text, [w * 0.07, h * 0.08, w * 0.86, h * 0.84], css(ink), face);
  };

export class Station {
  private readonly m = new THREE.Matrix4();
  private readonly solid: THREE.BufferGeometry[] = [];
  private readonly shiny: THREE.BufferGeometry[] = [];
  private readonly pics: { geo: THREE.PlaneGeometry; px: readonly [number, number, number, number]; draw: Draw }[] = []; // prettier-ignore
  private readonly more: THREE.Mesh[] = [];
  private px = 0;
  private py = 0;
  private row = 0;
  /** `light`: how much light of its own (`signs`: the signs); `sheet`: how many pixels high their picture is. */
  constructor(
    private readonly light = 0.42,
    private readonly sheet = 1024,
    private readonly signs = 0.6,
  ) {}

  /** Everything `draw` adds stands at `at`, turned `ry`. */
  put([x, y, z]: V3, ry: number, draw: () => void, tilt: readonly [number, number] = [0, 0]): this {
    const was = this.m.clone();
    this.m.multiply(
      new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(tilt[0], ry, tilt[1], 'YXZ'))
        .setPosition(x, y, z),
    );
    draw();
    this.m.copy(was);
    return this;
  }
  private tint(geo: THREE.BufferGeometry, c: THREE.Color, at: V3, [rx, ry, rz]: V3): THREE.BufferGeometry {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(...at),
    ).applyMatrix4(this.m);
    const n = g.attributes.position!.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }
  add(hex: number, geo: THREE.BufferGeometry, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): this {
    this.solid.push(this.tint(geo, toon(hex).color, at, rot));
    return this;
  }
  /** Standing on `at`: a box `w`, `h`, `d`. */
  box(hex: number, [w, h, d]: V3, [x, y, z]: V3, rot?: V3): this {
    return this.add(hex, new THREE.BoxGeometry(w, h, d), [x, y + h / 2, z], rot);
  }
  /** Standing on `at`: a cylinder or cone, `top` and `bottom` radius and height. */
  tube(hex: number, [top, bottom, h]: V3, [x, y, z]: V3, rot?: V3, seg = 10): this {
    return this.add(hex, new THREE.CylinderGeometry(top, bottom, h, seg), [x, y + h / 2, z], rot);
  }
  ball(hex: number, r: number, at: V3, scale: V3 = [1, 1, 1], rot?: V3): this {
    return this.add(hex, new THREE.SphereGeometry(r, 8, 6).scale(...scale), at, rot);
  }
  /** A straight rod from one point to another. */
  rod(hex: number, r: number, a: V3, b: V3, seg = 5): this {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const g = new THREE.CylinderGeometry(r, r, p.distanceTo(q), seg);
    g.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()),
    );
    return this.add(hex, g, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  }
  /** Everything of a model made elsewhere, in its plain colours: pictures on it are left out. */
  bake(model: THREE.Object3D, skip: (m: THREE.Mesh) => boolean = () => false): this {
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.visible || skip(m)) return;
      const mats = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshToonMaterial[];
      const whole = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
      const at = whole.attributes;
      const groups = Array.isArray(m.material) ? whole.groups : [{ start: 0, count: at.position!.count, materialIndex: 0 }]; // prettier-ignore
      for (const g of groups) {
        const mat = mats[g.materialIndex ?? 0]!;
        // Glass and the soft shadow underneath.
        if (mat.transparent && (mat.map || mat.opacity < 0.2)) continue;
        const part = new THREE.BufferGeometry();
        for (const k of ['position', 'normal'] as const)
          part.setAttribute(k, new THREE.Float32BufferAttribute(Array.from({ length: g.count * 3 }, (_, i) => at[k]!.array[g.start * 3 + i]!), 3)); // prettier-ignore
        part.applyMatrix4(m.matrixWorld);
        this.solid.push(this.tint(part, mat.color, [0, 0, 0], [0, 0, 0]));
      }
    });
    return this;
  }
  /** Something that shines: `bright` over 1 blooms. */
  glow(hex: number, bright: number, geo: THREE.BufferGeometry, at: V3, rot: V3 = [0, 0, 0]): this {
    this.shiny.push(this.tint(geo, new THREE.Color(hex).multiplyScalar(bright), at, rot));
    return this;
  }
  /** A flat picture, its middle at `at`, facing `ry`; `rx` lays it back. `dots`: pixels to the metre. */
  pic(at: V3, [w, h]: readonly [number, number], ry: number, draw: Draw, dots = 220, rx = 0): this {
    const [pw, ph] = [Math.round(w * dots), Math.round(h * dots)];
    if (this.px + pw > 2048) {
      this.px = 0;
      this.py += this.row + 4;
      this.row = 0;
    }
    const geo = new THREE.PlaneGeometry(w, h);
    geo
      .applyMatrix4(
        new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(...at),
      )
      .applyMatrix4(this.m);
    this.pics.push({ geo, px: [this.px, this.py, pw, ph], draw });
    this.px += pw + 4;
    this.row = Math.max(this.row, ph);
    return this;
  }
  /** A picture on a board with a rim, hung flat on a wall. */
  hang(at: V3, size: readonly [number, number], ry: number, draw: Draw, rim = 0x2a2c34, dots?: number): this {
    const [s, c] = [Math.sin(ry), Math.cos(ry)];
    this.box(rim, [size[0] + 0.07, size[1] + 0.07, 0.03], [at[0] - s * 0.018, at[1] - size[1] / 2 - 0.035, at[2] - c * 0.018], [0, ry, 0]); // prettier-ignore
    return this.pic(at, size, ry, draw, dots);
  }
  /** A picture with nothing to do with the sheet (a floor that repeats). */
  own(mesh: THREE.Mesh): this {
    this.more.push(mesh);
    return this;
  }
  /** How much of the sheet is used, down its height. Over 1 and the last signs are cut off. */
  get full(): number {
    return (this.py + this.row) / this.sheet;
  }

  build(name: string): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    const one = (geos: THREE.BufferGeometry[], mat: THREE.Material, shadow: boolean) => {
      if (!geos.length) return;
      const m = new THREE.Mesh(mergeGeometries(geos, false)!, mat);
      for (const g of geos) g.dispose();
      m.castShadow = m.receiveShadow = shadow;
      group.add(m);
    };
    // The camera opens up at night: the same lamps need less then, or the paper on the walls burns out.
    const k = litLevel() >= 1 ? 0.72 : 1.2;
    one(this.solid, lampPaint(this.light * k), true);
    one(this.shiny, (glowing ??= new THREE.MeshBasicMaterial({ vertexColors: true, fog: true })), false);
    if (this.pics.length) {
      const c = document.createElement('canvas');
      c.width = 2048;
      c.height = this.sheet;
      const x = c.getContext('2d')!;
      for (const { geo, px, draw } of this.pics) {
        x.save();
        x.translate(px[0], px[1]);
        x.beginPath();
        x.rect(0, 0, px[2], px[3]);
        x.clip();
        draw(x, px[2], px[3]);
        x.restore();
        const uv = geo.attributes.uv!;
        for (let i = 0; i < uv.count; i++)
          uv.setXY(
            i,
            (px[0] + uv.getX(i) * px[2]) / 2048,
            1 - (px[1] + (1 - uv.getY(i)) * px[3]) / this.sheet,
          );
      }
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const mat = selfLit(toonUnique({ map, color: 0xffffff, raw: true }), this.signs * (k < 1 ? 0.55 : 1.1));
      one(this.pics.map((p) => p.geo), mat, false); // prettier-ignore
    }
    for (const m of this.more) group.add(m);
    return group;
  }
}
