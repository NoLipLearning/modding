// PREVIEW ONLY: Eric's picks for movement: fighting the fall, dominoes, a funny way up, the slow-motion replay.
import {
  Actor,
  P,
  pose,
  carIn,
  tag,
  name,
  POSES,
  THREE,
  applyImpulse,
  look,
  openSet,
  q,
  run,
  staggerPose,
  cartwheel,
} from './kit';

const X0 = Number(q.get('x') ?? 0);
const Z0 = Number(q.get('z') ?? 8);
const toward = (a: Actor, i: number, to: { x: number; y: number; z: number }, speed: number) => {
  const p = a.at(i);
  const d = { x: to.x - p.x, y: to.y - p.y, z: to.z - p.z };
  const l = Math.hypot(d.x, d.y, d.z);
  if (l > 0.04) applyImpulse(a.rd!, i, d, Math.min(speed, l * speed * 2.5));
};
/** The new part: arms go out to where the ground is coming from, or for a rail if there is one in reach. */
export function brace(
  a: Actor,
  since: number,
  dir: { x: number; z: number },
  rail?: { y: number; at: (p: { x: number; z: number }) => { x: number; z: number } },
) {
  if (since > 1.1) return;
  const wind = Math.sin(since * 19);
  for (const [h, sh, s] of [
    [P.handL, P.shoulderL, 1],
    [P.handR, P.shoulderR, -1],
  ] as const) {
    const from = a.at(sh);
    if (rail) {
      const r = rail.at(from);
      if (Math.hypot(r.x - from.x, rail.y - from.y, r.z - from.z) < 0.75) {
        toward(a, h, { x: r.x, y: rail.y + 0.04, z: r.z }, 5);
        continue;
      }
    }
    // First the arms go round like a windmill, then out in front of the face.
    const early = Math.max(0, 1 - since / 0.4);
    toward(
      a,
      h,
      {
        x: from.x + dir.x * 0.42 + dir.z * s * 0.2,
        y: from.y - 0.25 + early * wind * s * 0.5,
        z: from.z + dir.z * 0.42 - dir.x * s * 0.2,
      },
      2.6,
    );
  }
  // One foot is thrown out to save it.
  if (since < 0.45) {
    const hip = a.at(P.hipL);
    toward(a, P.footL, { x: hip.x + dir.x * 0.5, y: 0.08, z: hip.z + dir.z * 0.5 }, 2.2);
  }
}
/** On the ground: up onto hands and knees, a hand slips, down again, and only then up. */
export function tryUp(a: Actor, t: number, slips: number[], up: number, wobble: number) {
  if (!a.rd) {
    const s = t - up;
    a.ease(s < 0.5 ? POSES.getUp : POSES.idle, 6);
    if (wobble && s > 0.4) {
      const p = a.pose.slice();
      staggerPose(p, 41, t * 1.4, wobble * Math.max(0, 1 - (s - 0.4) / 2.6), s);
      a.pose = p;
    }
    return;
  }
  const last = slips.filter((s) => s <= t).at(-1) ?? -9;
  if (t - last < 0.4) {
    a.loose();
    if (t - last < 0.05) {
      const f = { x: Math.sin(a.yaw), y: 0.1, z: Math.cos(a.yaw) };
      applyImpulse(a.rd, P.handL, f, 3);
      applyImpulse(a.rd, P.handR, { x: -f.x, y: 0, z: -f.z }, 2);
    }
    return;
  }
  const next = slips.find((s) => s > t) ?? up;
  const from = Math.max(last + 0.4, next - 1.2);
  if (t >= from) a.drive(POSES.crawl, 0.35 + 0.55 * ((t - from) / (next - from)));
  if (t >= up) a.rise(POSES.crawl);
}

const PUSH = pose({
  spineX: 0.25,
  shLx: -1.5,
  shLz: 0.05,
  elL: -0.1,
  shRx: -1.5,
  shRz: -0.05,
  elR: -0.1,
  hipLx: -0.45,
  kneeL: 0.3,
  hipRx: 0.35,
});
export const falls = {
  /** The same shove three times, seen from the side: as it is now, fighting it, and with a rail to grab. */
  brace() {
    const s = openSet();
    const at = [-4.3, -0.6, 3.1].map((x) => X0 + x);
    ['NOW', 'NEW: FIGHTS IT', 'NEW: GRABS THE RAIL'].forEach((n, i) => name(s, n, at[i]! + 0.5, 1.95, Z0));
    const steel = new THREE.MeshLambertMaterial({ color: 0x8d99a8 });
    const bar = (w: number, h: number, x: number, y: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), steel);
      m.position.set(x, y, Z0 - 0.42);
      m.castShadow = true;
      s.scene.add(m);
    };
    bar(2.2, 0.05, at[2]! + 0.8, 0.78);
    bar(2.2, 0.04, at[2]! + 0.8, 0.42);
    for (const x of [-0.25, 0.8, 1.85]) bar(0.05, 0.78, at[2]! + x, 0.39);
    const dir = { x: 1, z: 0 };
    const men = at.map((x) => new Actor(s, 0, { x, y: 0, z: Z0 }, Math.PI / 2));
    men.forEach((a, i) => {
      a.act = (t) => {
        if (t > 0.6 && t < 1 && !a.rd) {
          a.limp([1.7, 0.3, 0], P.neck, 2.2);
          if (i) a.shape = 'pain';
        }
        if (!i || !a.rd) {
          if (i) tryUp(a, t, [], 5.4, 0.7);
          return;
        }
        const since = t - 0.6;
        if (i === 1) brace(a, since, dir);
        else if (since > 0.12 && since < 2.1) {
          // One hand catches the rail and he hangs off it, feet going, until it slips.
          const h = a.at(P.handL);
          const gx = Math.min(at[2]! + 0.85, Math.max(at[2]! + 0.35, h.x));
          toward(a, P.handL, { x: gx, y: 0.8, z: Z0 - 0.4 }, 7);
          toward(a, P.neck, { x: at[2]! + 0.55, y: 0.85, z: Z0 - 0.1 }, 0.55);
          const w = Math.sin(since * 13);
          toward(a, P.footL, { x: at[2]! + 0.35 + w * 0.3, y: 0.1, z: Z0 }, 1.1);
          toward(a, P.footR, { x: at[2]! + 0.35 - w * 0.3, y: 0.1, z: Z0 + 0.1 }, 1.1);
        }
        if (t > 2.9) tryUp(a, t, i === 1 ? [4.1] : [], 5.4, 0.7);
      };
    });
    run(s, men, (_t, cam) => look(cam, [X0 + 0.3, 1.45, Z0 + 7.6], [X0 + 0.3, 0.85, Z0], 42));
  },
  /** One shove, and the whole queue goes. */
  domino() {
    const s = openSet();
    const n = 7;
    const people = Array.from(
      { length: n },
      (_, i) =>
        new Actor(
          s,
          i + 1,
          { x: X0 + (i % 2 ? 0.1 : -0.08), y: 0, z: Z0 - i * 0.78 },
          Math.PI * (i % 3 === 1 ? 0.08 : 0),
        ),
    );
    const cop = new Actor(
      s,
      { skin: 0xc59374, top: 0x1b2234, bottom: 0x1b2234, hair: 0x2a2018, vest: true, gloves: true },
      { x: X0, y: 0, z: Z0 + 1.25 },
      Math.PI,
    );
    cop.act = (t, a) => a.ease(t > 0.7 && t < 1.25 ? PUSH : POSES.idle, 18);
    const hit = new Array(n).fill(Infinity) as number[];
    hit[0] = 0.9;
    people.forEach((a, i) => {
      a.look = { x: X0, z: Z0 + 9 };
      a.act = (t) => {
        const d = { x: (i % 2 ? 1 : -1) * 0.16, z: -1 };
        if (!a.rd && t >= hit[i]!) {
          a.limp([d.x * 1.9, 0.25, d.z * 2.1], P.neck, 1.8);
          a.shape = 'pain';
        }
        if (a.rd && t < hit[i]! + 1.1) brace(a, t - hit[i]!, d);
        // Whoever is close behind gets it a moment later.
        const b = people[i + 1];
        if (a.rd && b && hit[i + 1] === Infinity) {
          const h = a.at(P.head);
          const k = a.at(P.pelvis);
          const near = Math.min(
            Math.hypot(h.x - b.pos.x, h.z - b.pos.z),
            Math.hypot(k.x - b.pos.x, k.z - b.pos.z),
          );
          if (near < 0.46) hit[i + 1] = t + 0.03;
        }
        if (a.rd && t > 4.6 + i * 0.25)
          tryUp(
            a,
            t,
            i % 3 === 0 ? [5.6 + i * 0.25] : [],
            (i % 3 === 0 ? 7.2 : 6) + i * 0.25,
            i % 2 ? 0.8 : 0,
          );
        else if (!a.rd && t > 5) tryUp(a, t, [], (i % 3 === 0 ? 7.2 : 6) + i * 0.25, i % 2 ? 0.8 : 0);
      };
    });
    // The last one saw it coming and is very pleased, until it gets there.
    run(s, [cop, ...people], (t, cam) => {
      const k = Math.min(1, Math.max(0, (t - 0.9) / 1.8));
      look(cam, [X0 + 5.4, 2.1, Z0 - 0.4 - 2.6 * k], [X0, 0.65, Z0 - 1.2 - 2.2 * k], 46);
    });
  },
  /** Three ways up, one of them ordinary. */
  getup() {
    const s = openSet();
    const three = [0, 1, 2].map(
      (i) => new Actor(s, [1, 2, 6][i]!, { x: X0 + (i - 1) * 1.7, y: 0, z: Z0 }, 0.1),
    );
    ['STEADY', 'WOBBLY', 'FALLS AGAIN'].forEach((n, i) => name(s, n, X0 + (i - 1) * 1.7, 2.05, Z0));
    three.forEach((a, i) => {
      let second = false;
      a.act = (t) => {
        if (t < 0.1 && !a.rd) {
          a.limp([0.3, 0, 1.6], P.neck, 1.5);
          return;
        }
        if (i < 2) return tryUp(a, t, [], 2.6, i ? 1 : 0);
        if (t < 4.9) return tryUp(a, t, [2.4], 3.6, 1);
        if (!second) {
          second = true;
          const rd = a.limp([-0.4, 0.5, -1.8], P.neck, 1);
          // His feet go out from under him.
          applyImpulse(rd, P.footL, { x: 0, y: 0.7, z: 1 }, 5);
          applyImpulse(rd, P.footR, { x: 0, y: 0.6, z: 1 }, 4.4);
          a.shape = 'pain';
        }
      };
    });
    run(s, three, (_t, cam) => look(cam, [X0 + 0.3, 1.7, Z0 + 7.6], [X0, 0.7, Z0], 38));
  },
  /** The best fall of the shift, wound back and played slowly. */
  slow() {
    const s = openSet();
    const ZS = 1.5;
    const a = new Actor(s, 1, { x: X0 - 5, y: 0, z: ZS }, 0);
    const car = carIn(s, { color: 0x1b2234, police: true, type: 'patrolSuv' });
    const HIT = 1;
    const V = 11;
    a.look = { x: X0 - 5, z: ZS + 9 };
    a.act = (t) => {
      if (t > HIT && !a.rd) {
        const rd = a.limp([3.6, 5.2, 0.3], P.pelvis, 1.2);
        cartwheel(rd, 1, 0.05, 9, 2.4);
        a.shape = 'pain';
      }
      if (a.rd && t < HIT + 0.9) brace(a, t - HIT, { x: 1, z: 0 });
    };
    const carX = (t: number) =>
      X0 - 7.65 - (t < HIT ? (HIT - t) * V : -(V / 5) * (1 - Math.exp(-(t - HIT) * 5)));
    const clock = (u: number) => (u < 1.05 ? u : u < 6.3 ? 1.05 + (u - 1.05) * 0.22 : 2.205 + (u - 6.3));
    tag((u) => (u > 1.05 ? { left: 'FALL OF THE SHIFT', right: 'REPLAY ×0.2' } : { left: 'LIVE' }));
    run(
      s,
      [a],
      (t, cam) => {
        const p = a.rd ? a.at(P.pelvis) : { ...a.pos, y: 0.8 };
        const ang = -0.25 + t * 0.16;
        look(
          cam,
          [p.x + Math.sin(ang) * 5.6, 0.7, p.z + Math.cos(ang) * 5.6],
          [p.x - 0.3, Math.max(0.6, p.y * 0.9), p.z],
          46,
        );
      },
      { clock, draw: (t) => car(carX(t), ZS, Math.PI / 2, t) },
    );
  },
};
