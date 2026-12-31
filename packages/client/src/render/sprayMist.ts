import * as THREE from 'three';
import { EXTINGUISHER } from '@ci/sim';
import { elsewhere } from './elsewhere';
import { rng } from './sculpt/sdf';

export type MistLook = {
  /** Furthest any drop gets from where the burst started, and the widest angle off its line, once it has spread. */
  reach: number;
  width: number;
  age: number;
};

export type SprayMist = {
  /**
   * A burst from `nozzle` (where the can is drawn) that fills the sim's own cone: from `eye` along
   * `dir`, `range` metres long and `cone` radians either side. `powder`: a handful of something in
   * this colour instead.
   */
  fired(
    nozzle: THREE.Vector3,
    eye: THREE.Vector3,
    dir: THREE.Vector3,
    range: number,
    cone: number,
    powder?: number,
    thick?: number,
  ): void;
  /** Call each frame with where the camera is. */
  update(dt: number, camera: THREE.Vector3): void;
  /** How hard the camera is being stung: 0 outside every cloud, up to 1 deep in a fresh one. */
  sting(): number;
  /** The clouds still hanging in the air. */
  look(): MistLook[];
  clear(): void;
};

const DROPS = 72;
const PEPPER = 0x8f5326;
/** Seconds for the burst to reach the end of its cone, then how long the cloud hangs before it is gone. */
const FLY = 0.32;
export const MIST_LIFE = 1.9;
const FADE_FROM = 0.8;
/** A little wind: the cloud slides this way as it hangs (metres a second). */
const WIND = new THREE.Vector3(0.2, 0.05, 0.1);
/** The first half metre in front of the can is a jet, not a cloud: you cannot sting yourself by standing still. */
const JET = 0.6;

type Burst = {
  age: number;
  nozzle: THREE.Vector3;
  eye: THREE.Vector3;
  dir: THREE.Vector3;
  range: number;
  cone: number;
  /** Where each drop ends up, relative to the eye. */
  to: Float32Array;
  /** The dots; none where C# draws the cloud. */
  points: THREE.Points | null;
  /** The grill man's powder: thicker, and it doesn't sting. */
  powder: boolean;
  /** How solid powder is: many puffs on top of each other have to be thin ones. */
  thick: number;
};

let dot: THREE.Texture | null | undefined;
/** A soft round dot (none where there is no canvas: the drops are then plain squares). */
function dotTexture(): THREE.Texture | null {
  if (dot !== undefined) return dot;
  if (typeof document === 'undefined') return (dot = null);
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  if (!g) return (dot = null);
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return (dot = new THREE.CanvasTexture(c));
}

/** The sting: orange heat crawling in from the edges of the view, drawn straight onto the screen. */
function stingOverlay(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSting: { value: 0 }, uTime: { value: 0 } },
    vertexShader:
      'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uSting; uniform float uTime;
      void main(){
        vec2 c = (vUv - 0.5) * vec2(1.0, 0.9);
        float edge = smoothstep(0.36, 0.7, length(c));
        float n = sin(vUv.y * 37.0 + uTime * 9.0) * sin(vUv.x * 29.0 - uTime * 7.0) * 0.5 + 0.5;
        gl_FragColor = vec4(0.8, 0.27, 0.05, uSting * edge * (0.4 + 0.3 * n));
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 999;
  mesh.visible = false;
  return mesh;
}

/**
 * Pepper spray in the air: each burst is a cone of mist that reaches exactly as far and as wide
 * as the sim's own cone, slides with a little wind and hangs for a second. Walk into one and the
 * edges of the view sting.
 */
const mistMaterial = () =>
  new THREE.PointsMaterial({
    color: PEPPER,
    map: dotTexture(),
    size: 0.16,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

/** A number from where and which way it was sprayed: the same on every player's computer, and in the video. */
function seedOf(eye: THREE.Vector3, d: THREE.Vector3): number {
  let h = 17;
  for (const v of [eye.x, eye.y, eye.z, d.x * 9, d.y * 9, d.z * 9])
    h = (Math.imul(h, 31) + Math.round(v * 100)) | 0;
  return h >>> 0;
}

function dots(powder?: number): THREE.Points {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3));
  const look = mistMaterial();
  if (powder !== undefined) look.color.setHex(powder);
  const points = new THREE.Points(geo, look);
  points.frustumCulled = false;
  return points;
}

export function createSprayMist(scene: THREE.Object3D, camera?: THREE.Object3D): SprayMist {
  const bursts: Burst[] = [];
  // One unseen drop that is always in the scene, so the mist's shader is built with the rest at
  // load and the first burst of a call does not stall a frame to build it.
  const warmGeo = new THREE.BufferGeometry();
  warmGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  const warm = new THREE.Points(warmGeo, mistMaterial());
  warm.frustumCulled = false;
  const other = elsewhere.mist?.();
  if (!other) scene.add(warm);
  const overlay = stingOverlay();
  camera?.add(overlay);
  let sting = 0;
  let clock = 0;
  const tmp = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();

  /** Where the cloud's cone starts now (it slides with the wind). */
  const apex = (b: Burst, out: THREE.Vector3) =>
    out.copy(b.eye).addScaledVector(WIND, Math.max(0, b.age - FLY));
  const strength = (b: Burst) =>
    b.age < FLY ? b.age / FLY : 1 - Math.max(0, (b.age - FADE_FROM) / (MIST_LIFE - FADE_FROM));
  /** 0..1: how far inside this burst's cloud a point is. */
  const inside = (b: Burst, p: THREE.Vector3): number => {
    tmp.copy(p).sub(apex(b, side));
    const d = tmp.length();
    if (d < JET || d > b.range) return 0;
    return tmp.dot(b.dir) / d >= Math.cos(b.cone) ? strength(b) : 0;
  };
  const remove = (b: Burst) => {
    if (b.points) {
      scene.remove(b.points);
      b.points.geometry.dispose();
      (b.points.material as THREE.Material).dispose();
    }
    bursts.splice(bursts.indexOf(b), 1);
  };
  const draw = (b: Burst) => {
    if (!b.points) return;
    const pos = b.points.geometry.attributes.position as THREE.BufferAttribute;
    const k = Math.min(1, b.age / FLY);
    const out = 1 - (1 - k) * (1 - k);
    apex(b, side);
    for (let i = 0; i < DROPS; i++) {
      // Out of the nozzle, opening into the cone the sim sprays (which starts at the eye).
      tmp.set(b.to[i * 3]!, b.to[i * 3 + 1]!, b.to[i * 3 + 2]!).add(side);
      tmp.lerpVectors(b.nozzle, tmp, out);
      pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
    pos.needsUpdate = true;
    const m = b.points.material as THREE.PointsMaterial;
    m.opacity = (b.powder ? b.thick : 0.2) * strength(b);
    m.size = 0.16 + 0.34 * out;
  };

  return {
    fired(nozzle, eye, dir, range, cone, powder, thick = 0.42) {
      const d = dir.clone().normalize();
      side.set(d.z, 0, -d.x);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      up.crossVectors(side, d);
      // The dice come from the burst, so everybody on the call sees the same cloud.
      const seed = seedOf(eye, d);
      const dice = rng(seed);
      const to = new Float32Array(DROPS * 3);
      for (let i = 0; i < DROPS; i++) {
        // The first ring of drops marks the very edge and end of the cone; the rest fill it.
        const rim = i < 10;
        const r = range * (rim ? 1 : 0.2 + 0.8 * Math.sqrt(dice()));
        const a = cone * (rim ? 1 : Math.sqrt(dice())) * 0.999;
        const turn = rim ? (i / 10) * Math.PI * 2 : dice() * Math.PI * 2;
        tmp
          .copy(d)
          .multiplyScalar(Math.cos(a))
          .addScaledVector(side, Math.sin(a) * Math.cos(turn))
          .addScaledVector(up, Math.sin(a) * Math.sin(turn))
          .multiplyScalar(r * 0.999);
        to.set([tmp.x, tmp.y, tmp.z], i * 3);
      }
      const points = other ? null : dots(powder);
      if (points) scene.add(points);
      // (Fewer and softer puffs there: each has to be thicker than a dot.)
      other?.burst(seed, nozzle, eye, d, range, cone, powder ?? PEPPER, powder === undefined ? 0.3 : Math.min(0.7, thick * 1.6), powder !== undefined); // prettier-ignore
      const b: Burst = {
        age: 0,
        nozzle: nozzle.clone(),
        eye: eye.clone(),
        dir: d,
        range,
        cone,
        to,
        points,
        powder: powder !== undefined,
        thick,
      };
      bursts.push(b);
      draw(b);
    },
    update(dt, cam) {
      clock += dt;
      other?.update(dt);
      let now = 0;
      for (const b of [...bursts]) {
        // Powder is on you at once and then settles; spray hangs.
        b.age += b.powder && b.age > FLY ? dt * 2 : dt;
        if (b.age >= MIST_LIFE) {
          remove(b);
          continue;
        }
        draw(b);
        if (!b.powder) now = Math.max(now, inside(b, cam));
      }
      // It comes on at once and eases off over about half a second once you are out.
      sting = now > sting ? now : Math.max(now, sting - dt * 2);
      overlay.visible = sting > 0.004;
      overlay.material.uniforms.uSting!.value = sting;
      overlay.material.uniforms.uTime!.value = clock;
    },
    sting: () => sting,
    look: () =>
      bursts.map((b) => {
        let reach = 0;
        let width = 0;
        for (let i = 0; i < DROPS; i++) {
          tmp.set(b.to[i * 3]!, b.to[i * 3 + 1]!, b.to[i * 3 + 2]!);
          const d = tmp.length();
          reach = Math.max(reach, d);
          width = Math.max(width, Math.acos(Math.min(1, tmp.dot(b.dir) / d)));
        }
        return { reach, width, age: b.age };
      }),
    clear() {
      for (const b of [...bursts]) remove(b);
      other?.clear();
      sting = 0;
      overlay.visible = false;
    },
  };
}

/** A sim spray event as a burst of mist: the cone runs from the event's start toward its end. */
export function mistFromEvent(
  mist: SprayMist,
  nozzle: THREE.Vector3,
  e: { a: { x: number; y: number; z: number }; b: { x: number; y: number; z: number } },
  pepper: { range: number; cone: number },
): void {
  const eye = new THREE.Vector3(e.a.x, e.a.y, e.a.z);
  mist.fired(nozzle, eye, new THREE.Vector3(e.b.x, e.b.y, e.b.z).sub(eye), pepper.range, pepper.cone);
}

/** What comes out of a fire extinguisher: pale, dry, and gone sooner than spray. */
export const DRY = 0xeef0ee;
/** A puff of it (`extinguisher` event), out to where it ends. */
export function puffFromEvent(
  mist: SprayMist,
  nozzle: THREE.Vector3,
  e: { a?: { x: number; y: number; z: number }; b?: { x: number; y: number; z: number } },
): void {
  if (!e.a || !e.b) return;
  const eye = new THREE.Vector3(e.a.x, e.a.y, e.a.z);
  const dir = new THREE.Vector3(e.b.x, e.b.y, e.b.z).sub(eye);
  mist.fired(nozzle, eye, dir, dir.length(), EXTINGUISHER.cone, DRY, 0.1);
}
