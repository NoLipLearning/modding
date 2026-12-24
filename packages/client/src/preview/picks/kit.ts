// PREVIEW ONLY: a small film set in the real town with the real bodies and the real ragdoll, for trying ideas
// out before anybody builds them into the rules. Nothing in here is in the game.
import * as THREE from 'three';
import { buildCatalog, heightAt, type Level } from '@ci/shared';
import {
  forwardKinematics,
  POSES,
  pose,
  createWorld,
  emptyInput,
  step,
  rollLook,
  type ExpressionCue as Expression,
  type World,
} from '@ci/sim';
import { P, createRagdoll, particlesFromSkeleton, type Ragdoll } from '../../../../sim/src/ragdoll/body';
import { stepRagdoll } from '../../../../sim/src/ragdoll/solver';
import { ragdollSkeleton } from '../../../../sim/src/ragdoll/skeleton';
import { applyImpulse, cartwheel, pushBody } from '../../../../sim/src/ragdoll/forces';
import { DEFAULT_RAGDOLL_STYLE } from '../../../../sim/src/ragdoll/styles';
import { staggerPose } from '../../../../sim/src/unsteady';
import { createRng } from '../../../../sim/src/rng';
import { QUALITY } from '../../quality';
import { performanceAt } from '../../render/expression';
import { createHumanView, type HumanColors, type HumanView } from '../../render/humanView';
import { createRenderer } from '../../render/renderer';
import { setRenderTime } from '../../render/timeOfDay';
import { createWorldViews } from '../../views';
import { buildCar, type CarParams } from '../../render/car';
import { newMotion, stepMotion } from '../../render/carMotion';

export { P, pose, applyImpulse, cartwheel, pushBody, staggerPose, POSES, THREE, rollLook, heightAt };
export const q = new URLSearchParams(location.search);
const files = <T>(m: Record<string, T>) => Object.values(m);
export const catalog = buildCatalog(
  files(import.meta.glob('../../../../../content/levels/*.json', { eager: true, import: 'default' })),
  files(import.meta.glob('../../../../../content/incidents/*.json', { eager: true, import: 'default' })),
);
const DT = 1 / 30;
export type V3 = [number, number, number];

export function openSet(call = 'drunk-disorderly', time = 'day', edit?: (l: Level) => Level) {
  const inc = { ...catalog.incidents.find((i) => i.id === call)!, scenes: undefined };
  let level = catalog.levels[inc.level]!;
  if (edit) level = edit(structuredClone(level));
  const w: World = createWorld(level, inc, { seed: 3, driverMode: 'comply', twists: 'none' });
  for (let i = 0; i < 15; i++) step(w, emptyInput(w));
  setRenderTime(time as 'day');
  const views = createWorldViews(w.level, 8);
  const screen = document.createElement('canvas');
  screen.id = 'screen';
  screen.style.cssText = 'width:100vw;height:100vh;display:block';
  document.body.append(screen);
  const out = createRenderer(screen, QUALITY.high);
  const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0, flash: 0, recon: false, fade: 0, smoke: null };
  // The call's own people are sent home: the set is empty.
  views.driver.root.visible = false;
  views.officer.root.visible = false;
  return { w, level: w.level, views, scene: views.scene, camera: views.camera, out, post };
}
export type Set = ReturnType<typeof openSet>;

export const COLLIDERS = (s: Set) =>
  s.level.colliders.map((c) => ({ ...c })) as unknown as Parameters<typeof stepRagdoll>[3];

/** One person on the set: walks and poses like anybody, goes limp, gets up again. */
export class Actor {
  v: HumanView;
  pose = POSES.idle.slice();
  rd: Ragdoll | null = null;
  prevPos = { x: 0, y: 0, z: 0 };
  face: Expression | undefined;
  faceFrom = 0;
  shape: 'pain' | 'out' | undefined;
  look: { x: number; z: number; y?: number } | null = null;
  mouth = 0;
  reel: [number, number] | undefined;
  extra: Record<string, unknown> = {};
  /** What this one does each tick. */
  act: (t: number, me: Actor) => void = () => {};
  t0 = 0;
  constructor(
    public s: Set,
    look: HumanColors | number,
    public pos: { x: number; y: number; z: number },
    public yaw = 0,
  ) {
    this.v = createHumanView(typeof look === 'number' ? { ...CAST[look % CAST.length]! } : look, s.scene);
    this.pos.y = heightAt(s.level, pos.x, pos.z);
    this.prevPos = { ...this.pos };
  }
  limp(vel: V3 = [0, 0, 0], at: number = P.neck, speed = 0): Ragdoll {
    this.rd = createRagdoll(
      forwardKinematics(this.pose, this.pos, this.yaw),
      forwardKinematics(this.pose, this.prevPos, this.yaw),
      DEFAULT_RAGDOLL_STYLE,
    );
    const l = Math.hypot(...vel);
    if (l) {
      const d = { x: vel[0] / l, y: vel[1] / l, z: vel[2] / l };
      pushBody(this.rd, d, l);
      if (speed) applyImpulse(this.rd, at, d, speed);
    }
    return this.rd;
  }
  at(i: number) {
    const p = this.rd!.pos;
    return { x: p[i * 3]!, y: p[i * 3 + 1]!, z: p[i * 3 + 2]! };
  }
  /** Muscles: pulls the body toward a pose stood where it lies. */
  drive(pose: readonly number[], strength: number, yaw = this.yaw, dy = 0) {
    const h = this.at(P.pelvis);
    const y = heightAt(this.s.level, h.x, h.z) + dy;
    this.rd!.drive = {
      target: particlesFromSkeleton(forwardKinematics(pose as number[], { x: h.x, y, z: h.z }, yaw)),
      strength,
    };
    this.rd!.sleeping = false;
  }
  loose() {
    if (this.rd) this.rd.drive = null;
  }
  /** Back to being posed, from where the body is. */
  rise(pose: readonly number[], yaw = this.yaw) {
    const h = this.at(P.pelvis);
    this.pos = { x: h.x, y: heightAt(this.s.level, h.x, h.z), z: h.z };
    this.prevPos = { ...this.pos };
    this.yaw = yaw;
    this.pose = pose.slice();
    this.rd = null;
  }
  headYaw() {
    const [h, p] = [this.at(P.head), this.at(P.pelvis)];
    return Math.atan2(h.x - p.x, h.z - p.z);
  }
  ease(to: readonly number[], rate: number) {
    const k = 1 - Math.exp(-rate * DT);
    this.pose = this.pose.map((v, i) => v + (to[i]! - v) * k);
  }
  draw(t: number) {
    const v = this.v;
    if (this.rd) v.applySkeleton(ragdollSkeleton(this.rd), t);
    else {
      v.root.position.set(this.pos.x, this.pos.y, this.pos.z);
      v.root.rotation.set(0, this.yaw, 0);
      v.applyLivePose(this.pose, {
        t,
        x: this.pos.x,
        z: this.pos.z,
        yaw: this.yaw,
        lookAt: this.look,
        ...(this.look ? { eyes: 1.35 } : {}),
        voice: this.mouth,
        ...(this.reel ? { reel: this.reel } : {}),
        ...this.extra,
      });
    }
    v.update(t);
    v.setFace(this.shape, this.mouth, 0, performanceAt(this.face, t, this.shape), {
      gaze: this.rd ? null : this.look,
    });
  }
}

/** The cast: every skin, men unless a scene says otherwise. */
const man = (
  skin: number,
  hair: number,
  hairdo: string,
  outfit: string,
  top: number,
  bottom: number,
  more: object = {},
) => ({ skin, hair, hairdo, outfit, top, bottom, sex: 'm', ...more }) as unknown as HumanColors;
export const CAST: HumanColors[] = [
  man(0xe8b58c, 0x5a3a20, 'short', 'tee', 0xc9402f, 0x2c3a5c),
  man(0xf0c6a2, 0xb5762c, 'curly', 'hoodie', 0x3f7f5a, 0x3a3f4a),
  man(0x9a6240, 0x1c1512, 'buzz', 'polo', 0xe0c15a, 0x2b2f3a),
  man(0xd9a273, 0x1f1712, 'long', 'tank', 0xe9e6dc, 0x46506a),
  man(0xedbf9b, 0xcfcac0, 'crop', 'polo', 0x6f8fb8, 0x6b5a48, { old: true, glasses: true }),
  man(0x6a4129, 0x15100d, 'curly', 'tee', 0x4a78c8, 0x2a2a33),
  man(0xe3aa80, 0x7a4a24, 'bald', 'tee', 0x7a5ab0, 0x39424f),
  man(0xf2cba8, 0x2e2018, 'short', 'bartender', 0xf0ede4, 0x1e2026),
];
export const expr = (name: Expression['name'], from: number, until = 999): Expression =>
  ({ name, from, until, release: until + 1, held: true }) as Expression;

/** Runs the set: thirty ticks a second, then a picture. */
export function run(
  s: Set,
  actors: Actor[],
  shot: (t: number, cam: THREE.PerspectiveCamera) => void,
  more: {
    tick?: (t: number) => void;
    draw?: (t: number) => void;
    boxes?: unknown[];
    clock?: (t: number) => number;
  } = {},
) {
  let n = 0;
  const rng = createRng(7);
  const boxes = [...(COLLIDERS(s) as unknown[]), ...(more.boxes ?? [])] as Parameters<typeof stepRagdoll>[3];
  const snaps = new Map<Actor, Float64Array>();
  const frameAt = (shown: number) => {
    const t = more.clock ? more.clock(shown) : shown;
    while (n * DT < t - 1e-6) {
      const now = n * DT;
      more.tick?.(now);
      for (const a of actors) {
        const was = { ...a.pos };
        a.act(now, a);
        a.prevPos = was;
      }
      for (const a of actors) {
        if (!a.rd) {
          snaps.delete(a);
          continue;
        }
        snaps.set(a, a.rd.pos.slice());
        stepRagdoll(
          a.rd,
          DT,
          now,
          boxes,
          s.level.bounds,
          rng,
          (x, z) => heightAt(s.level, x, z),
          undefined,
          false,
          actors.filter((b) => b !== a && b.rd).map((b) => b.rd!),
        );
        const h = a.at(P.pelvis);
        a.pos = { x: h.x, y: heightAt(s.level, h.x, h.z), z: h.z };
      }
      n++;
    }
    // Between two ticks (slow motion) the body is drawn on its way from one to the next.
    const k = 1 - (n * DT - t) / DT;
    for (const a of actors) {
      const was = snaps.get(a);
      const real = a.rd?.pos;
      if (a.rd && was && k < 0.99) a.rd.pos = real!.map((v, i) => was[i]! + (v - was[i]!) * k);
      a.draw(t);
      if (a.rd && real) a.rd.pos = real as Float64Array;
    }
    more.draw?.(t);
    const cam = s.camera;
    cam.aspect = innerWidth / innerHeight;
    shot(t, cam);
    cam.updateProjectionMatrix();
    s.out.render(s.scene, cam, s.post, DT);
  };
  Object.assign(window, { frameAt });
  frameAt(0.001);
  document.title = 'ready';
}
export const look = (cam: THREE.PerspectiveCamera, from: V3, at: V3, fov = 45) => {
  cam.position.set(...from);
  cam.fov = fov;
  cam.up.set(0, 1, 0);
  cam.lookAt(...at);
};

/** A car on the set: call the answer with where it is. The body leans and dips by itself. */
export function carIn(s: Set, p: CarParams) {
  const v = buildCar({ x: 0, y: 0, z: 0 }, p, s.scene);
  const m = newMotion();
  let was: { x: number; z: number; t: number } | null = null;
  const put = (x: number, z: number, yaw: number, t: number, lights = false) => {
    const speed = was && t > was.t ? Math.hypot(x - was.x, z - was.z) / (t - was.t) : 0;
    if (!was || t > was.t) {
      stepMotion(m, { speed, yaw }, t);
      was = { x, z, t };
    }
    v.group.rotation.order = 'YXZ';
    v.group.position.set(x, heightAt(s.level, x, z) + m.heave, z);
    v.group.rotation.set(m.pitch, yaw, m.roll);
    if (v.lightMats) {
      v.lightMats.red.emissiveIntensity = lights && Math.floor(t * 6) % 2 ? 2.4 : 0;
      v.lightMats.blue.emissiveIntensity = lights && !(Math.floor(t * 6) % 2) ? 2.4 : 0;
    }
  };
  return Object.assign(put, { v });
}
/** A name over somebody's head, drawn flat on the picture. */
const names: { s: Set; text: string; at: THREE.Vector3; size: number }[] = [];
export function name(s: Set, text: string, x: number, y: number, z: number, size = 21) {
  names.push({ s, text, at: new THREE.Vector3(x, y, z), size });
  if (!('overlay' in window)) tag(() => ({}));
}
/** Words over the picture: a tag in the corners and a line of speech at the bottom. */
export function tag(f: (t: number) => { left?: string; right?: string; say?: string; who?: string }) {
  Object.assign(window, {
    overlay(g: CanvasRenderingContext2D, t: number, W: number, H: number) {
      const o = f(t);
      const u = H / 540;
      for (const n of names) {
        const v = n.at.clone().project(n.s.camera);
        if (v.z < 1)
          pill(
            n.text,
            ((v.x + 1) / 2) * W,
            ((1 - v.y) / 2) * H,
            n.size,
            'center',
            n.text.startsWith('NEW') ? '#12723f' : '#10141ce0',
          );
      }
      function pill(
        text: string,
        x: number,
        y: number,
        size: number,
        align: 'left' | 'right' | 'center',
        bg: string,
      ) {
        g.font = `800 ${size * u}px "DejaVu Sans", system-ui, sans-serif`;
        g.textBaseline = 'middle';
        const w = g.measureText(text).width + size * u;
        const h = size * 1.6 * u;
        const l = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
        g.fillStyle = bg;
        g.beginPath();
        g.roundRect(l, y, w, h, 8 * u);
        g.fill();
        g.fillStyle = '#fff';
        g.textAlign = 'left';
        g.fillText(text, l + (size / 2) * u, y + h / 2 + u);
      }
      if (o.left)
        pill(o.left, 16 * u, 16 * u, 26, 'left', o.left.startsWith('NEW') ? '#12723f' : '#10141ce0');
      if (o.right) pill(o.right, W - 16 * u, 16 * u, 22, 'right', '#a11d1de0');
      if (o.say) pill((o.who ? o.who + ': ' : '') + o.say, W / 2, H - 62 * u, 25, 'center', '#10141ce0');
    },
  });
}
export const NEW = q.get('v') !== 'now';
/** Everybody's own patrol uniform. */
export const COP = {
  skin: 0xc59374,
  top: 0x1b2234,
  bottom: 0x1b2234,
  hair: 0x2a2018,
  vest: true,
  gloves: true,
};
