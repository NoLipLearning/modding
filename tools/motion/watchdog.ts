import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { vi } from 'vitest';
import type { Level, TimeOfDay } from '@ci/shared';
import { callLooks, walkerId, type Frame, type SimEvent, type World } from '@ci/sim';
import { groundY } from '../../packages/client/src/render/terrain';
import type { HumanView } from '../../packages/client/src/render/humanView';
import { frameAt } from '../../packages/client/src/video/frames';
import type { WorldViews } from '../../packages/client/src/views';

/**
 * Watches how everybody moves in a whole call, as the game draws them (render/humanView.ts through
 * views.ts, no graphics card), 60 pictures a second, and writes down what no body can do.
 */
export type Fault = {
  call: string;
  kind: string;
  who: string;
  /** Seconds into the call. */
  t: number;
  /** How bad, in the kind's own unit (rad/s, metres, turns, seconds). */
  size: number;
  /** What was going on that may excuse it (limp, tased, hit). */
  excuse: string;
  detail: string;
  /** Metres from the player's eye, and whether it was on screen. */
  far: number;
  seen: boolean;
};

/** Node has no canvas (this one takes every stroke and draws nothing) and no web server for the dog. */
export function fakeBrowser(): void {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  const el = () => ({ width: 0, height: 0, getContext: () => g });
  vi.stubGlobal('document', { createElement: el, createElementNS: el });
  vi.stubGlobal('fetch', async (url: string) => {
    const file = readFileSync(
      new URL(`../../packages/client/public/${String(url).replace(/^\//, '')}`, import.meta.url),
    );
    return {
      ok: true,
      arrayBuffer: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.length),
    };
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
}

/** The parts of a body that are watched: from one joint to the next. */
const LIMBS = [
  ['back', 'hips', 'neck'],
  ['upperArmL', 'shoulderL', 'elbowL'],
  ['upperArmR', 'shoulderR', 'elbowR'],
  ['forearmL', 'elbowL', 'handL'],
  ['forearmR', 'elbowR', 'handR'],
  ['thighL', 'hipL', 'kneeL'],
  ['thighR', 'hipR', 'kneeR'],
] as const;
/** Radians a second no limb goes on its own (a boxer's forearm is about 25, a sprinter's thigh 33). */
const FAST = { limb: 40, head: 22, turn: 14 };
/** Faster than anyone runs, metres a second. */
const RUN = 10;

type Someone = {
  id: string;
  h: HumanView;
  limp: boolean;
  down: boolean;
  tased: boolean;
  seated: boolean;
  /** The sim's own place for them, to tell its jumps from the drawing's. */
  pos: { x: number; z: number };
};
type Memory = {
  t: number;
  at: THREE.Vector3;
  yaw: number;
  dirs: THREE.Vector3[];
  face: THREE.Vector3;
  limp: boolean;
  hurtAt: number;
  turned: number;
  turnFrom: { t: number; at: THREE.Vector3 };
  stillSince: number;
  floatSince: number;
  gun: number;
  id: string;
};

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** Everyone drawn in this frame. */
function everyone(views: WorldViews, f: Frame, w: World): Someone[] {
  const out: Someone[] = [];
  const civ = (id: string) =>
    views.bodyHit({ kind: 'civilian', id } as Extract<SimEvent, { type: 'shot' }>['hit']);
  const add = (id: string, h: HumanView | null | undefined, o: Omit<Someone, 'id' | 'h'>) => {
    if (h?.root.visible) out.push({ id, h, ...o });
  };
  [f.driver, ...(f.extras ?? [])].forEach((d, i) =>
    add(i ? `extra${i}` : 'suspect', i ? views.extras[i - 1] : views.driver, {
      limp: !!d.ragdoll,
      down: (d.pose[0] ?? 1) < 0.6,
      tased: !!d.tased,
      seated: !!d.inCar || ((d.pose[12] ?? 0) < -1.2 && (d.pose[14] ?? 0) < -1.2),
      pos: d.pos,
    }),
  );
  f.civilians?.forEach((c, i) => {
    if (c.gone) return;
    add(w.civilians[i]!.id, views.civilians[i], {
      limp: !!c.body,
      down: (c.pose[0] ?? 1) < 0.6,
      tased: false,
      seated: (c.pose[12] ?? 0) < -1.2,
      pos: c.pos,
    });
  });
  f.walkers?.forEach((p, i) =>
    add(`walker:${i}`, civ(walkerId(i)), {
      limp: !!p.body,
      down: !!p.down || p.ride !== undefined,
      tased: false,
      seated: false,
      pos: p.pos,
    }),
  );
  f.ems?.medics.forEach((m, n) =>
    add(`medic:${m.i ?? n}`, civ(`medic:${m.i ?? n}`), {
      limp: !!m.body,
      down: !!m.down || (m.pose[0] ?? 1) < 0.6,
      tased: false,
      seated: !!m.up || (m.pose[12] ?? 0) < -1.2,
      pos: m.pos,
    }),
  );
  f.fireCrew?.men.forEach((m) =>
    add(`fire:${m.i}`, civ(`fire:${m.i}`), {
      limp: !!m.body,
      down: m.act === 'down',
      tased: false,
      seated: false,
      pos: m,
    }),
  );
  if (f.k9)
    add('k9:handler', civ('k9:handler'), {
      limp: !!f.k9.handler.body,
      down: !!f.k9.handler.down,
      tased: false,
      seated: false,
      pos: f.k9.handler.pos,
    });
  [f.officer, ...(f.others ?? [])].forEach((o, i) =>
    add(`officer:${i}`, views.teammates[i], {
      limp: !!o.body,
      down: !!o.lying || !o.alive,
      tased: false,
      seated: !!o.seated,
      pos: o.pos,
    }),
  );
  return out;
}

export type Play = {
  call: string;
  world: World;
  views: WorldViews;
  /** One tick of the sim. */
  step(w: World): void;
  seconds: number;
  /** Every picture, for a closer look at one moment (trace.run.ts). */
  onPicture?(f: Frame, all: readonly Someone[]): void;
};

/** Plays a call to its end (or `seconds`) and lists what no body can do. */
export function watchCall(p: Play): { faults: Fault[]; pictures: number; bodies: number; ended: boolean } {
  const { views, world: w } = p;
  views.setLevel(w.level as Level);
  views.setSpeechScene(w.incident.id, w.seed);
  const looks = callLooks(w.incident, w.seed);
  views.setCivilians(w.incident.civilians, looks.civilians);
  views.setExtras(looks.extras);
  views.setDriverLook(looks.driver);
  views.setTeammates(
    w.officers.map((_, i) => `Unit ${i}`),
    0,
  );
  const faults = new Map<string, Fault>();
  const been = new Map<string, Memory>();
  const cars = new Map<string, { t: number; x: number; z: number; yaw: number }>();
  const cam = views.camera;
  const frustum = new THREE.Frustum();
  let pictures = 0;
  const bodies = new Set<string>();
  let events = 0;
  let last = -1;
  const talks: { who: string; from: number; until: number; to: number }[] = [];

  const note = (
    kind: string,
    who: string,
    t: number,
    size: number,
    detail: string,
    at: THREE.Vector3,
    excuse = '',
  ) => {
    const seen = frustum.containsPoint(_v.copy(at).setY(at.y + 0.9));
    const key = `${kind}|${who}|${excuse}|${detail.split(' ')[0]}`;
    const was = faults.get(key);
    if (was && (was.seen && !seen ? true : was.size >= size && was.seen === seen)) return;
    faults.set(key, {
      call: p.call,
      kind,
      who,
      t: Math.round(t * 1000) / 1000,
      size: Math.round(size * 100) / 100,
      excuse,
      detail,
      far: Math.round(at.distanceTo(cam.position) * 10) / 10,
      seen,
    });
  };

  const look = (f: Frame) => {
    const { officer: o } = f;
    cam.position.set(o.pos.x, o.pos.y + 1.38, o.pos.z);
    cam.rotation.set(o.pitch, o.yaw, 0);
    cam.updateMatrixWorld(true);
    views.applyFrame(f);
    if (w.officers.length > 1) views.applyTeammates(f);
    frustum.setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    );
    pictures++;
    const dt = f.t - last;
    last = f.t;
    const here = everyone(views, f, w);
    p.onPicture?.(f, here);
    for (const s of here) {
      bodies.add(s.id);
      const { h } = s;
      h.root.updateMatrixWorld(true);
      const joint = (n: keyof HumanView['pivots']) => h.pivots[n]!.getWorldPosition(new THREE.Vector3());
      const at = joint('hips');
      const feet = Math.min(at.y, h.root.position.y);
      const dirs = LIMBS.map(([, a, b]) => joint(b).sub(joint(a)).normalize());
      const face = new THREE.Vector3(0, 0, 1).applyQuaternion(h.pivots.neck!.getWorldQuaternion(_q));
      // (Part way between two ways of lying, rotation.y alone says something else.)
      const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(h.root.quaternion);
      const yaw = Math.atan2(ahead.x, ahead.z);
      const spot = new THREE.Vector3(at.x, feet, at.z);
      if (![...at.toArray(), ...dirs.flatMap((d) => d.toArray())].every(Number.isFinite)) {
        note('notANumber', s.id, f.t, 1, 'joint', spot.set(s.pos.x, 0, s.pos.z));
        continue;
      }
      const big = h.pivots.hips!.getWorldScale(_w);
      if (Math.min(big.x, big.y, big.z) < 0.05) note('noSize', s.id, f.t, big.x, 'hips', spot);
      const m = been.get(s.id);
      // Hit, tased or knocked about: anything goes for a moment.
      const shaken = s.limp || (m && m.limp !== s.limp) || s.tased;
      const hurtAt = shaken ? f.t : (m?.hurtAt ?? -99);
      const excuse = s.limp ? 'limp' : s.tased ? 'tased' : f.t - hurtAt < 0.6 ? 'getting up or hit' : '';
      const next: Memory = {
        t: f.t, at, yaw, dirs, face, limp: s.limp, hurtAt, id: s.id,
        turned: 0, turnFrom: { t: f.t, at }, stillSince: f.t, floatSince: -1, gun: -1,
      }; // prettier-ignore
      been.set(s.id, next);
      if (!m || f.t - m.t > 0.05 || dt <= 0) {
        // Somebody new in the picture: out of a door is one thing, out of the air another.
        if ((!m || f.t - m.t > 0.05) && f.t > 0.5) note('popIn', s.id, f.t, 1, 'appeared', spot);
        continue;
      }
      const step = f.t - m.t;
      // Teleports.
      const moved = Math.hypot(at.x - m.at.x, at.z - m.at.z);
      if (moved / step > RUN) note('teleport', s.id, f.t, moved, 'moved', spot, excuse);
      const rose = Math.abs(at.y - m.at.y);
      if (rose / step > 7) note('hipsJump', s.id, f.t, rose, 'hips', spot, excuse);
      // Turning on the spot.
      let turn = Math.atan2(Math.sin(yaw - m.yaw), Math.cos(yaw - m.yaw));
      if (s.limp) turn = 0;
      if (Math.abs(turn) / step > FAST.turn)
        note('turnSnap', s.id, f.t, Math.abs(turn) / step, 'body', spot, excuse);
      next.turned = m.turned + turn;
      next.turnFrom = m.turnFrom;
      if (Math.hypot(at.x - m.turnFrom.at.x, at.z - m.turnFrom.at.z) > 1 || Math.abs(turn) / step < 0.3) {
        next.turned = 0;
        next.turnFrom = { t: f.t, at };
      } else if (Math.abs(next.turned) > Math.PI * 2.2)
        note('spinning', s.id, f.t, Math.abs(next.turned) / (Math.PI * 2), 'turns', spot, excuse);
      // Limbs, seen from the body itself, so a turn is not counted twice.
      LIMBS.forEach(([name], i) => {
        const was = m.dirs[i]!.clone().applyAxisAngle(_w.set(0, 1, 0), turn);
        const v = dirs[i]!.angleTo(was) / step;
        if (v > FAST.limb) note('limbSnap', s.id, f.t, v, name, spot, excuse);
      });
      const nod = face.angleTo(m.face.clone().applyAxisAngle(_w.set(0, 1, 0), turn)) / step;
      if (nod > FAST.head) note('headSnap', s.id, f.t, nod, 'head', spot, excuse);
      // Which way things bend: elbows forward, knees back.
      if (!s.limp) {
        for (const k of ['kneeL', 'kneeR'] as const) {
          const bend = h.pivots[k]!.rotation.x;
          if (bend < -0.12) note('kneeBack', s.id, f.t, -bend, k, spot, excuse);
        }
        for (const e of ['elbowL', 'elbowR'] as const) {
          const bend = h.pivots[e]!.rotation.x;
          if (bend > 0.12) note('elbowBack', s.id, f.t, bend, e, spot, excuse);
        }
        const nk = Math.abs(h.pivots.neck!.rotation.y);
        if (nk > 1.4) note('neckTwist', s.id, f.t, nk, 'neck', spot, excuse);
      }
      // Feet in the air while standing: the lower ankle's height over the ground.
      if (!s.limp && !s.down && !s.seated) {
        const ankle = Math.min(
          ...(['kneeL', 'kneeR'] as const).map((k) => {
            const p = h.pivots[k]!.localToWorld(new THREE.Vector3(0, -0.45, 0));
            return p.y - Math.max(groundY(p.x, p.z), h.root.position.y - 0.02);
          }),
        );
        next.floatSince = ankle > 0.12 ? (m.floatSince < 0 ? f.t : m.floatSince) : -1;
        if (next.floatSince >= 0 && f.t - next.floatSince > 0.5)
          note('floating', s.id, f.t, ankle, 'feet', spot, excuse);
        const over = h.root.position.y - groundY(h.root.position.x, h.root.position.z);
        if (over > 0.1 || over < -0.1) note('offGround', s.id, f.t, over, 'root', spot, excuse);
      }
      // Not a hair moves: people breathe.
      const still =
        dirs.every((d, i) => d.distanceTo(m.dirs[i]!) < 1e-6) &&
        moved < 1e-6 &&
        face.distanceTo(m.face) < 1e-6;
      next.stillSince = still ? m.stillSince : f.t;
      if (!s.limp && f.t - next.stillSince > 2)
        note('statue', s.id, f.t, f.t - next.stillSince, 'still', spot, excuse);
      // The gun is in the hand.
      if (h.gun.visible) {
        const g = h.gun.getWorldPosition(_v.set(0, 0, 0)).distanceTo(joint('handR'));
        const gl = h.gun.getWorldPosition(_v).distanceTo(joint('handL'));
        if (Math.min(g, gl) > 0.35) note('gunAway', s.id, f.t, Math.min(g, gl), 'gun', spot, excuse);
      }
      // Gliding: going somewhere with legs that do not move.
      if (!s.limp && !s.down && !s.seated && moved / step > 0.6) {
        const legs = [5, 6].reduce(
          (n, i) => n + dirs[i]!.angleTo(m.dirs[i]!.clone().applyAxisAngle(_w.set(0, 1, 0), turn)),
          0,
        );
        next.gun = legs / step < 0.15 ? (m.gun < 0 ? f.t : m.gun) : -1;
        if (next.gun >= 0 && f.t - next.gun > 0.4)
          note('gliding', s.id, f.t, f.t - next.gun, 'legs', spot, excuse);
      }
      // Two in one place.
      for (const o of here)
        if (o.id > s.id && !s.limp && !o.limp && !s.seated && !o.seated) {
          const d = Math.hypot(o.pos.x - s.pos.x, o.pos.z - s.pos.z);
          if (d < 0.22) note('sameSpot', s.id, f.t, 0.22 - d, `with:${o.id}`, spot, excuse);
        }
      // Talking to the officer with their back turned.
      for (const l of talks)
        if (
          l.who === s.id &&
          f.t > l.from + 1 &&
          f.t < l.until &&
          !s.limp &&
          !s.down &&
          !s.seated &&
          moved / step < 0.3
        ) {
          const to = Math.atan2(o.pos.x - at.x, o.pos.z - at.z);
          const off = Math.abs(Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)));
          if (off > 1.9 && spot.distanceTo(cam.position) < 8)
            note('backTurned', s.id, f.t, off, 'yaw', spot, excuse);
        }
    }
    // Gone from one picture to the next.
    const now = new Set(here.map((s) => s.id));
    for (const [id, m] of been)
      if (!now.has(id) && f.t - m.t < 0.05 && f.t > m.t) note('popOut', id, f.t, 1, 'vanished', m.at);
    // The dog.
    const crown = views.dogCrown(new THREE.Vector3());
    const dog = been.get('k9');
    if (crown && f.k9) {
      if (dog && f.t - dog.t < 0.05 && f.t > dog.t) {
        const v = crown.distanceTo(dog.at) / (f.t - dog.t);
        if (v > 14) note('dogJump', 'k9', f.t, v, f.k9.dog.mode, crown);
      }
      been.set('k9', { ...(dog ?? ({} as Memory)), t: f.t, at: crown } as Memory);
      now.add('k9');
    }
    // Cars: the drawn list is the sim's own, so watch that.
    for (const c of w.cars) {
      const was = cars.get(c.id);
      const spot = new THREE.Vector3(c.pos.x, 0, c.pos.z);
      if (!was) {
        // The stopped car is scenery until it rolls: the same drawing, so nothing pops up.
        if (f.t > 0.5 && c.id !== 'sedan') note('carPopIn', c.id, f.t, 1, 'appeared', spot);
      } else if (f.t - was.t > 0.02) {
        const v = Math.hypot(c.pos.x - was.x, c.pos.z - was.z) / (f.t - was.t);
        if (v > Math.max(8, Math.abs(c.speed) * 1.8 + 4)) note('carJump', c.id, f.t, v, 'moved', spot);
        const y = Math.abs(Math.atan2(Math.sin(c.yaw - was.yaw), Math.cos(c.yaw - was.yaw))) / (f.t - was.t);
        if (y > 5) note('carTurnSnap', c.id, f.t, y, 'turned', spot);
      } else continue;
      cars.set(c.id, { t: f.t, x: c.pos.x, z: c.pos.z, yaw: c.yaw });
    }
    for (const [id, c] of cars)
      if (!w.cars.some((x) => x.id === id)) {
        cars.delete(id);
        note('carPopOut', id, f.t, 1, 'vanished', new THREE.Vector3(c.x, 0, c.z));
      }
  };

  const end = Math.round(p.seconds * 30);
  let i = 0;
  for (; i < end && !(w.mission.ended && w.t > (w.mission.endAt ?? 0)); i++) {
    p.step(w);
    for (; events < w.events.length; events++) {
      const e = w.events[events]!;
      views.officerAct(e);
      if (e.type === 'shot' || e.type === 'brawlHit') views.jolt(e);
      if (e.type === 'shot' && e.hit) {
        const who =
          e.hit.kind === 'driver'
            ? e.hit.si
              ? `extra${e.hit.si}`
              : 'suspect'
            : 'id' in e.hit
              ? String(e.hit.id)
              : '';
        const m = been.get(who);
        if (m) m.hurtAt = e.t;
      }
      if (e.type === 'speak' && e.who !== 'officer')
        talks.push({
          who:
            e.who === 'driver'
              ? e.si
                ? `extra${e.si}`
                : 'suspect'
              : String((e as { id?: string }).id ?? e.who),
          from: e.t,
          until: e.t + 2.5,
          to: 0,
        });
    }
    while (talks.length && talks[0]!.until < w.t - 1) talks.shift();
    const n = w.frames.length;
    if (n < 2) continue;
    const a = w.frames[n - 2]!.t;
    for (const k of [0.5, 1]) {
      const f = frameAt(w.frames, a + k / 30);
      if (f) look(f);
    }
  }
  return { faults: [...faults.values()], pictures, bodies: bodies.size, ended: w.mission.ended };
}

export const timesOf = (when: readonly TimeOfDay[] | undefined): TimeOfDay[] => [
  ...(when ?? (['night'] as const)),
];
