/**
 * Everybody's rubber face: the actor that decides, the picture it is drawn on and the head that bends,
 * for one body. Wounds are part of it: what is torn out of the head stretches with it, blood runs over
 * the drawn face, an eye by a wound swells shut, and every hit makes the whole face jump.
 */
import * as THREE from 'three';
import { bodyLit, setBodyLight } from './bodyLight';
import type { Face } from '@ci/sim';
import type { Speaking } from '../audio/mouthTrack';
import type { Eyes } from './attention';
import type { Performance } from './expression';
import { createActor, restingFace, type ActorFrame, type Input } from './faceActing';
import { bendPoint, createBend, MOUTH_Y, type Bend } from './faceBend';
import { drawFace, type Bleed, type FaceStyle } from './faceDraw';
import type { Torn } from './faceTorn';
import { toonGradient } from './style';

/** `?faces=old` puts the flat stamped faces back, for comparing. */
export const liveFaces = (): boolean =>
  typeof document !== 'undefined' &&
  !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('faces') === 'old');

/** How rubbery (0 to 1): where the slider stood on the page Eric said yes to. */
export const RUBBER = 0.6;
const W = 480;
const H = 576;

type Picture = { mat: THREE.MeshToonMaterial; g: CanvasRenderingContext2D; tex: THREE.CanvasTexture };
/** Pictures nobody is using: handed to the next body instead of thrown away. */
const spare: Picture[] = [];
function picture(): Picture | null {
  const had = spare.pop();
  if (had) return had;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshToonMaterial({
    map: tex,
    gradientMap: toonGradient(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  return { mat: bodyLit(mat), g, tex };
}

/**
 * Who gets redrawn this picture. Drawing a face is the dear part (moving the head costs next to
 * nothing), so people close by are drawn every time and the rest take turns, less often the further off.
 */
const crowd = { eye: new THREE.Vector3(), to: new THREE.Vector3(0, 0, -1), drawn: 0, total: 0 };
const PER_PICTURE = 7;
/** Once per picture, before anybody is posed: where the camera is. */
export function lookFrom(camera: THREE.Camera, seed = 0, t = 0): void {
  faceMotion.current?.begin(seed, Math.floor(t * 30 + 1e-6));
  camera.getWorldPosition(crowd.eye);
  camera.getWorldDirection(crowd.to);
  crowd.drawn = 0;
  setBodyLight();
}
/** Close enough to the camera for real fingers instead of mittens. */
export const viewerNear = (p: THREE.Vector3): boolean => crowd.eye.distanceToSquared(p) < 9 * 9;
/** For checks: how many faces have been drawn so far. */
export const facesDrawn = (): number => crowd.total;
/** Seconds between drawings for somebody this far away, in front of the camera or not. */
export function drawEvery(distance: number, inFront: boolean): number {
  if (!inFront && distance > 2) return 0.5;
  return distance < 5 ? 0 : distance < 10 ? 1 / 30 : distance < 20 ? 1 / 12 : distance < 40 ? 0.25 : 1;
}

export type FaceInput = {
  face?: Face;
  eyes?: Eyes;
  performance?: Performance;
  speaking?: Speaking;
  /** How open by loudness alone, for whoever has no line to follow. */
  opening?: number;
  /** Off while the body is a falling ragdoll: its neck belongs to the fall. */
  neck?: boolean;
  shock?: boolean;
  /** A face full of pepper spray. */
  blind?: boolean;
  /** Who they are watching (world), for eyes that stay on them while the head catches up. */
  gaze?: { x: number; z: number; y?: number } | null;
};
/** The widest hole one handgun round leaves, going in or coming out (gore.ts), in the head's own units. */
const ONE_ROUND = 0.0205;
type Hurt = { x: number; y: number; z: number; t: number; k: number; r: number };
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _down = new THREE.Vector3();
const _way = new THREE.Vector3();
/** The eyes above the neck joint, in metres. */
const EYES = 0.29;

/**
 * Everything soft on a head is a weight on a spring, dragged about by the skull: it hangs back when they
 * set off, swings past when they stop, bounces a little as they run and slops about when they hit the floor.
 */
export function createSlosh() {
  const at = new THREE.Vector3();
  const from = new THREE.Vector3();
  const off = new THREE.Vector3();
  const v = new THREE.Vector3();
  const speed = new THREE.Vector3();
  const W = 25;
  const Z = 0.2;
  const STEP = 1 / 240;
  /** Starting afresh takes two looks: one for the place, one for the speed they were already going. */
  let fresh = 2;
  let owed = 0;
  return {
    /** How far the soft parts are behind the skull (metres, world). */
    off,
    reset() {
      fresh = 2;
      off.set(0, 0, 0);
      v.set(0, 0, 0);
    },
    knock(x: number, y: number, z: number) {
      v.x += x;
      v.y += y;
      v.z += z;
    },
    /** `bounce`: how much of the going up and down counts (1 all of it). */
    step(dt: number, x: number, y: number, z: number, bounce = 1) {
      from.copy(at);
      at.set(x, y, z);
      if (fresh === 2 || from.distanceToSquared(at) > 0.25) {
        fresh = 1;
        return;
      }
      if (dt <= 0) return;
      // Only a change of speed drags it: a steady walk leaves it where it is.
      _way.copy(at).sub(from).divideScalar(dt);
      if (fresh) speed.copy(_way);
      fresh = 0;
      v.x -= _way.x - speed.x;
      v.y -= (_way.y - speed.y) * bounce;
      v.z -= _way.z - speed.z;
      speed.copy(_way);
      owed = Math.min(owed + dt, 0.1);
      for (; owed >= STEP; owed -= STEP) {
        v.addScaledVector(off, -W * W * STEP).multiplyScalar(1 - 2 * Z * W * STEP);
        off.addScaledVector(v, STEP);
      }
      const far = off.length();
      if (far > 0.12) off.multiplyScalar(0.12 / far);
    },
  };
}

/** Optional presentation driver. Finish the pose before the renderer updates world matrices. */
export type FaceRequest = {
  root: THREE.Object3D;
  input: Input;
  rest: ReturnType<typeof restingFace>;
  position: THREE.Vector3;
  kick: THREE.Vector3;
  show: (a: ActorFrame, offset: THREE.Vector3) => void;
};
export const faceMotion: {
  current?: { begin(seed: number, tick: number): void; add(request: FaceRequest): void };
} = {};

export function createFaceRig(o: {
  seed: number;
  quirk: number;
  neck: THREE.Object3D;
  root: THREE.Object3D;
  head: () => THREE.Mesh;
  /** The mesh the picture is wrapped on. */
  mesh: THREE.Mesh;
  /** What wounds have taken out of the picture. */
  torn?: () => Torn | null;
}) {
  const bend = createBend();
  let style: FaceStyle = {};
  const kick = new THREE.Vector3();
  let actor = createActor(o.seed);
  const dressAs = (skin: number, fem: boolean, old: boolean) => {
    const next: FaceStyle = {
      fem,
      old,
      dark: new THREE.Color(skin).getHSL({ h: 0, s: 0, l: 0 }).l < 0.3,
      tooth: !old && (o.quirk & 7) === 0,
      ...(old ? { brow: '#6d5f57', browW: 0.0105 } : fem ? { browW: 0.011 } : {}),
    };
    if (old !== style.old) actor = createActor(o.seed, restingFace(o.quirk, old));
    style = next;
    due = 0;
  };
  let pic: Picture | null = null;
  let last = NaN;
  let due = 0;
  let mood: string = '';
  let hurts: Hurt[] = [];
  let hurtL = 0;
  let hurtR = 0;
  /** When blood first got into the mouth. */
  let mouthAt = Infinity;
  let shown: Bend = {
    jaw: 0,
    st: 1,
    sq: 0,
    brow: 0,
    wob: 0,
    t: 0,
    puffL: 0,
    puffR: 0,
    pucker: 0,
    lean: 0,
    sway: 0,
    flap: 0,
  };
  const slosh = createSlosh();
  /** The head's matrix is the last picture's, so it goes with the last picture's time step. */
  let dt0 = 0;
  let settling = 0;
  let frame: ActorFrame | null = null;
  /** The body has gone for good: healing it must not dress it again. */
  let gone = false;

  const paint = (t: number, a: ActorFrame) => {
    pic ??= picture();
    if (!pic) return;
    if (o.mesh.material !== pic.mat && !dressed(o.mesh)) o.mesh.material = pic.mat;
    const front = hurts.filter((h) => h.z > 0.035 && Math.abs(h.x) < 0.1 && h.y > 0.03 && h.y < 0.29);
    let runs: Bleed[] = [];
    if (front.length) {
      _down.set(0, -1, 0).applyQuaternion(o.head().getWorldQuaternion(_q).invert());
      const l = Math.hypot(_down.x, _down.y);
      // On their back the blood has nowhere to run on the face: it only wells up round the hole.
      runs = front.map((h) => ({
        x: h.x,
        y: h.y,
        age: Math.max(0, t - h.t),
        dx: l > 0.01 ? _down.x / l : 0,
        dy: l > 0.01 ? _down.y / l : -1,
        k: h.k * Math.min(1, 0.25 + l),
        r: h.r,
      }));
    }
    drawFace(pic.g, a, style, RUBBER, {
      runs,
      mouth: Math.max(0, Math.min(1, (t - mouthAt) / 2.5)),
      torn: o.torn?.(),
      big: front.some((h) => h.r > ONE_ROUND && Math.hypot(h.x, h.y - MOUTH_Y) < h.r + 0.05),
    });
    pic.tex.needsUpdate = true;
    crowd.drawn++;
    crowd.total++;
  };
  /** The picture's material is swapped for its bent copy as soon as it is worn. */
  const dressed = (m: THREE.Mesh) => (m.material as THREE.MeshToonMaterial).map === pic?.tex;

  return {
    dressAs,
    /** Everything on the head right now bends with it (built with the body, before a call starts). */
    dress(refit = false) {
      if (!gone) bend.dress(o.neck, o.head(), refit);
    },
    step(t: number, i: FaceInput) {
      gone = false;
      const dt = t - last;
      // A jump (a new call, the replay wound back): settle straight into the new face.
      const jump = !(dt >= 0 && dt < 0.5);
      last = t;
      if (jump) hurts = hurts.filter((h) => h.t <= t);
      const face = i.face ?? 'calm';
      const p = face === 'pain' || face === 'out' ? undefined : i.performance;
      // Where the head is and which way it faces, as last drawn.
      const world = o.neck.matrixWorld;
      world.decompose(_p, _q, _scale);
      _q.invert();
      let look = i.eyes === 1 || i.eyes === -1 ? i.eyes : 0;
      let lookY = 0;
      if (i.gaze) {
        // Watching the officer means the lens on their chest; anybody else, their face.
        const you = Math.hypot(i.gaze.x - crowd.eye.x, i.gaze.z - crowd.eye.z) < 0.7;
        _way.set(
          you ? crowd.eye.x : i.gaze.x,
          you ? crowd.eye.y : (i.gaze.y ?? _p.y + EYES),
          you ? crowd.eye.z : i.gaze.z,
        );
        _way.sub(_p).y -= EYES;
        _way.applyQuaternion(_q);
        const side = Math.atan2(_way.x, _way.z);
        const flat = Math.hypot(_way.x, _way.z);
        const seen = Math.abs(side) < 1.9 && flat > 0.15 && _way.length() < 12;
        look = seen ? Math.max(-1, Math.min(1, side / 0.6)) : 0;
        lookY = seen ? Math.max(-1, Math.min(1, Math.atan2(_way.y, flat) / 0.55)) : 0;
      }
      const input: Input = {
        mood: p ? p.name : face,
        under: face,
        level: p ? p.full : 1,
        look,
        lookY,
        lips: i.speaking?.track ?? null,
        at: i.speaking?.at ?? 0,
        rough: i.speaking ? i.speaking.rough : (i.opening ?? 0),
        shock: !!i.shock,
        blind: !!i.blind,
        hurtL,
        hurtR,
      };
      const show = (a: ActorFrame, drag: THREE.Vector3) => {
        frame = a;
        if (i.neck !== false && face !== 'out') {
          const big = 0.85 + 0.45 * RUBBER;
          o.neck.rotation.x += (a.pitch + a.lean * 0.5) * big;
          o.neck.rotation.y += a.yaw * big;
          o.neck.rotation.z += a.roll * big;
        }
        // A cheek with a hole by it cannot hold much air.
        const L = a.lip;
        const jaw = Math.min(
          1.35,
          L.jaw * 0.95 + L.open * 0.12 + a.open * (1 - 0.4 * a.talk) + 0.08 * a.shake,
        );
        shown = {
          jaw: (0.018 + 0.042 * RUBBER) * Math.max(0, jaw) * (1 + 0.25 * a.shake * RUBBER),
          st:
            Math.max(0.8, Math.min(1.25, 1 + (a.st - 1) * (0.4 + 1.3 * RUBBER) + 0.9 * drag.y)) +
            0.05 * RUBBER * (L.jaw - 0.25 * L.shut),
          sq: a.sq * 0.9 + 0.8 * Math.max(0, a.smile) * (1 - 0.3 * a.talk) + 0.2 * L.wide,
          brow: Math.max(0, -(a.bl + a.br) / 2),
          wob: a.shake * 0.006 * RUBBER,
          t: a.t,
          puffL: Math.min(1 - 0.4 * hurtL, a.puffL + 0.22 * L.round + 0.3 * L.shut * RUBBER),
          puffR: Math.min(1 - 0.4 * hurtR, a.puffR + 0.22 * L.round + 0.3 * L.shut * RUBBER),
          pucker: Math.min(1, L.round + a.pucker * 0.8),
          lean: drag.z,
          sway: drag.x,
          flap: 0.28 * drag.y,
        };
        const now = input.mood;
        if (jump || now !== mood) due = 0;
        mood = now;
        _p.copy(o.root.position).y += 1.3;
        _p.sub(crowd.eye);
        const far = _p.length();
        const every = drawEvery(far, _p.dot(crowd.to) > -0.5);
        const late = t - due;
        // Somebody who has waited long enough goes first, however many have been drawn already.
        if (!pic || due === 0 || (late >= 0 && (far < 5 || crowd.drawn < PER_PICTURE || late > 0.25))) {
          paint(t, a);
          due = t + every;
        }
        bend.dress(o.neck, o.head());
        bend.set(shown);
      };
      if (faceMotion.current) {
        const inverse = _q.clone();
        faceMotion.current.add({
          root: o.root,
          input,
          rest: restingFace(o.quirk, !!style.old),
          kick,
          position: new THREE.Vector3(0, 0.5, 0).applyMatrix4(world),
          show: (a, offset) => {
            if (!gone) show(a, offset.applyQuaternion(inverse).multiplyScalar(2.2 * RUBBER));
          },
        });
        return;
      }
      if (jump) settling = 2;
      if (settling > 0) {
        settling--;
        slosh.reset();
      }
      _way.set(0, 0.5, 0).applyMatrix4(world);
      // Steps come in time with the wobble's own swing: on somebody's feet most of the bounce is left out,
      // or a walk pumps the head up and down like a balloon. A fall keeps all of it.
      const tall = _p.y - o.root.position.y;
      slosh.step(dt0, _way.x, _way.y, _way.z, 1 - 0.8 * Math.max(0, Math.min(1, (tall - 0.6) / 0.2)));
      dt0 = jump ? 0 : dt;
      const drag = _way
        .copy(slosh.off)
        .applyQuaternion(_q)
        .multiplyScalar(2.2 * RUBBER);
      if (jump) actor.forget();
      if (jump) for (let k = 0; k < 14; k++) actor.update(0.1, { ...input, lips: null, rough: 0 });
      const a = actor.update(jump ? 0 : dt, input);
      show(a, drag);
    },
    /** A round, a fist or a fall: `k` 1 is a pistol round. */
    flinch(k: number, dx = 0, dz = 0) {
      const l = Math.hypot(dx, dz);
      k = Math.min(1.3, k);
      o.neck.getWorldQuaternion(_q).invert();
      _way.set(l ? dx / l : 0, 0, l ? dz / l : 0);
      if (faceMotion.current) {
        kick.set(-1.5 * k * _way.x, -0.9 * k, -1.5 * k * _way.z);
        return;
      }
      slosh.knock(-1.5 * k * _way.x, -0.9 * k, -1.5 * k * _way.z);
      _way.applyQuaternion(_q);
      if (l) actor.flinch(k, _way.x, _way.z);
      else actor.flinch(k);
    },
    /** Something was torn out of the head at this spot (the head mesh's own units). */
    wound(x: number, y: number, z: number, t: number, r: number) {
      const old = hurts.find((h) => Math.hypot(h.x - x, h.y - y, h.z - z) < 0.045);
      if (old) {
        // Shot again in the same place, or one of the bites round the same hole.
        old.r = Math.max(old.r, Math.min(0.06, r + Math.hypot(old.x - x, old.y - y) * 0.7));
        return;
      }
      // A handgun's hole is small (gore.ts), but a face still bleeds and swells from one.
      const k = Math.min(1, Math.max(0.65, r / 0.03));
      if (hurts.length < 6) hurts.push({ x, y, z, t, k, r });
      if (z > -0.02 && y > 0) {
        if (x > -0.02) hurtL = Math.min(1, hurtL + 0.75 * k);
        if (x < 0.02) hurtR = Math.min(1, hurtR + 0.75 * k);
      }
      due = 0;
    },
    /** Hit somewhere that brings blood up into the mouth. */
    cough(t: number) {
      mouthAt = Math.min(mouthAt, t + 0.4);
    },
    heal() {
      kick.setScalar(0);
      hurts = [];
      hurtL = hurtR = 0;
      mouthAt = Infinity;
      due = 0;
      if (!gone) bend.dress(o.neck, o.head(), true);
    },
    /** Where a spot on the resting head (the head mesh's own units) is now. */
    bent: (p: THREE.Vector3) => bendPoint(shown, p),
    /** For checks: the holes in the head. */
    hurts: (): readonly Hurt[] => hurts,
    /** For checks: the controls as last drawn. */
    get frame() {
      return frame;
    },
    get shown() {
      return shown;
    },
    /** The body is going: everything it borrowed goes back for the next one. */
    release() {
      gone = true;
      bend.undress();
      if (pic) {
        spare.push(pic);
        pic = null;
      }
    },
  };
}
export type FaceRig = ReturnType<typeof createFaceRig>;
