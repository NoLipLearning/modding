import * as THREE from 'three';
import { firePass } from './firePass';

/**
 * The cloud a dye pack throws up: hot pink smoke you can half see through, that bursts out, rolls up
 * and thins away to nothing. It used to be a few solid dark red lumps, and Eric read them as clouds of
 * blood (Dec 24), so it must never go back to a blood colour or to something solid.
 */
export const DYE_SMOKE_LIFE = 6.5;
const PUFFS = 70;

const rnd = (i: number, k: number) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

export type SmokePuff = { x: number; y: number; z: number; r: number; alpha: number };

/** Where puff `i` is `since` seconds after the bang, how big, and how much of it is left. */
export function dyePuff(i: number, since: number): SmokePuff {
  const turn = i * 2.39996;
  const life = 2.4 + rnd(i, 1) * (DYE_SMOKE_LIFE - 2.4);
  const k = Math.min(1, Math.max(0, since / life));
  // Thrown out hard, stopped by the air, then it only drifts and climbs.
  const out = 1 - Math.exp(-since * (4 + 3 * rnd(i, 2)));
  const far = Math.sqrt(rnd(i, 3)) * 1.05 * out + since * 0.09;
  const swirl = turn + since * 0.12;
  return {
    x: Math.cos(swirl) * far,
    y: 0.3 + 1.45 * rnd(i, 4) * out + since * (0.05 + 0.09 * rnd(i, 5)),
    z: Math.sin(swirl) * far,
    r: (0.2 + 0.26 * rnd(i, 6)) * Math.min(1, 0.25 + since * 5) + since * 0.085,
    alpha: Math.min(1, since * 12) * (1 - k) ** 1.6 * 0.6,
  };
}

export type DyeSmoke = { points: THREE.Points; update(since: number | null): void };

/** `dark` and `light`: its shaded and its lit side, linear; the dye pack's pink when left out. */
export function createDyeSmoke(
  dark = new THREE.Color(0.34, 0.008, 0.1),
  light = new THREE.Color(0.95, 0.07, 0.34),
): DyeSmoke {
  const geo = new THREE.BufferGeometry();
  const at = new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3);
  // Size, how much is left, and a number of its own for its shape and shade.
  const look = new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3);
  geo.setAttribute('position', at);
  geo.setAttribute('look', look);
  const mat = new THREE.ShaderMaterial({
    uniforms: { tall: { value: 720 }, dark: { value: dark }, light: { value: light } },
    vertexShader: `attribute vec3 look; uniform float tall; varying float vLeft; varying float vOwn;
      void main(){
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * p;
        gl_PointSize = min(tall, look.x * projectionMatrix[1][1] * tall / max(0.1, -p.z));
        // A puff right on the lens would be a flat pink screen: it clears as it gets there.
        vLeft = look.y * smoothstep(0.3, 1.3, -p.z);
        vOwn = look.z;
      }`,
    fragmentShader: `uniform vec3 dark; uniform vec3 light; varying float vLeft; varying float vOwn;
      void main(){
        vec2 c = gl_PointCoord * 2.0 - 1.0;
        float a = atan(c.y, c.x);
        // A lumpy edge, no two alike.
        float edge = 0.8 + 0.09 * sin(a * 5.0 + vOwn * 40.0) + 0.06 * sin(a * 9.0 - vOwn * 71.0);
        float body = 1.0 - smoothstep(edge * 0.35, edge, length(c));
        if (body * vLeft < 0.004) discard;
        // Lit from above, like everything else in the room.
        float lit = clamp(0.5 - c.y * 0.45 + (vOwn - 0.5) * 0.9, 0.0, 1.0);
        gl_FragColor = vec4(mix(dark, light, lit), body * vLeft);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'dyeSmoke';
  points.frustumCulled = false;
  points.visible = false;
  const size = new THREE.Vector2();
  points.onBeforeRender = (r) => {
    const target = r.getRenderTarget();
    mat.uniforms.tall!.value = target ? target.height : r.getDrawingBufferSize(size).y;
  };
  return {
    points,
    update(since) {
      points.visible = since !== null && since >= 0 && since < DYE_SMOKE_LIFE;
      if (!points.visible) return;
      if (firePass) {
        const a = firePass.data;
        a[0] = since!;
        firePass.run(0, 1, PUFFS * 6);
        for (let i = 0, o = 0; i < PUFFS; i++, o += 6) {
          at.setXYZ(i, a[o]!, a[o + 1]!, a[o + 2]!);
          look.setXYZ(i, a[o + 3]!, a[o + 4]!, a[o + 5]!);
        }
      } else
        for (let i = 0; i < PUFFS; i++) {
          const p = dyePuff(i, since!);
          at.setXYZ(i, p.x, p.y, p.z);
          look.setXYZ(i, p.r, p.alpha, rnd(i, 7));
        }
      at.needsUpdate = look.needsUpdate = true;
    },
  };
}
