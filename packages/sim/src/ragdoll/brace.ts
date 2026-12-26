import { P, SUBSTEPS, TICK, type Ragdoll } from './body';
import { steer } from './forces';

/**
 * Nobody who is awake falls like a plank (Eric, Dec 25: "funnier falls, but polish this more, it looks odd").
 * For the first moments of a fall they fight it: the arms go round like windmills, then reach for the ground they
 * are going to meet, and in the air the feet pedal. The hands and feet are drawn along and
 * nothing is added to the body as a whole, so where somebody lands is still up to the fall. The dead, the tased and the cuffed do nothing of the kind.
 */
export const BRACE = {
  /** Windmills for this long, then reaching, and all over by `end` (s). */
  mill: 0.32,
  end: 0.95,
  /** Hips lower than this off the ground: they are down, it is over (m). */
  down: 0.3,
  /** How fast the hands go round (radians a second), and the most they are ever moved at (m/s). */
  spin: 19,
  fast: 6.5,
} as const;
const H = TICK / SUBSTEPS;
const ARMS = [
  [P.shoulderL, P.handL, 1],
  [P.shoulderR, P.handR, -1],
] as const;

/** They start to go over at `t`, awake: call it while they are still as they stood. Sitting down there is nothing to save. */
export function startBrace(rd: Ragdoll, t: number): void {
  const y = (i: number) => rd.pos[i * 3 + 1]!;
  if (Math.min(y(P.hipL), y(P.hipR)) - Math.max(y(P.kneeL), y(P.kneeR)) > 0.13) rd.brace = t;
}

/** One tick of it. `floor`: how high the ground is under them. */
export function braceStep(rd: Ragdoll, t: number, floor: number): void {
  if (rd.brace === undefined) return;
  const was = rd.prev.slice();
  flail(rd, t, rd.brace, floor);
  // What goes into the arms comes out of the rest of them: thin air holds nobody up and pushes nobody along.
  const n = was.length / 3;
  for (let x = 0; x < 3; x++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += rd.prev[i * 3 + x]! - was[i * 3 + x]!;
    for (let i = 0; i < n; i++) rd.prev[i * 3 + x]! -= sum / n;
  }
}

function flail(rd: Ragdoll, t: number, from: number, floor: number): void {
  const s = t - from;
  const at = (i: number, x: number) => rd.pos[i * 3 + x]!;
  const speed = (i: number, x: number) => (at(i, x) - rd.prev[i * 3 + x]!) / H;
  if (s > BRACE.end || rd.tased || rd.drive || rd.handsBehind || (s > 0.2 && at(P.pelvis, 1) - floor < BRACE.down)) return; // prettier-ignore
  // Which way they are going over.
  const [vx, vz] = [speed(P.neck, 0), speed(P.neck, 2)];
  const v = Math.hypot(vx, vz);
  const [dx, dz] = v > 0.2 ? [vx / v, vz / v] : [0, 0];
  const ease = Math.min(1, s / 0.06) * Math.min(1, (BRACE.end - s) / 0.2);
  for (const [shoulder, hand, side] of ARMS) {
    if (rd.limp[hand]) continue;
    const own = [0, 1, 2].map((x) => speed(shoulder, x));
    const go = [0, 1, 2].map((x) => at(hand, x) - at(shoulder, x));
    let want: number[];
    if (s < BRACE.mill) {
      // Round the shoulder, in the plane they are falling in: one arm a little behind the other.
      const w = BRACE.spin * (side > 0 ? 1 : 0.8);
      const along = go[0]! * dx + go[2]! * dz;
      want = [-go[1]! * dx * w, along * w, -go[1]! * dz * w];
    } else {
      const to = [
        at(shoulder, 0) + dx * 0.3 + dz * side * 0.14,
        floor + 0.05,
        at(shoulder, 2) + dz * 0.3 - dx * side * 0.14,
      ];
      want = to.map((q, x) => (q - at(hand, x)) * 9);
    }
    const l = Math.hypot(...want);
    const k = l > BRACE.fast ? BRACE.fast / l : 1;
    steer(rd, [hand], 0.6 * ease, () => ({
      x: own[0]! + want[0]! * k,
      y: own[1]! + want[1]! * k,
      z: own[2]! + want[2]! * k,
    }));
  }
  // Both feet off the ground: they run on the spot.
  if (Math.min(at(P.footL, 1), at(P.footR, 1)) - floor < 0.3) return;
  for (const [foot, hip, side] of [
    [P.footL, P.hipL, 1],
    [P.footR, P.hipR, -1],
  ] as const) {
    if (rd.limp[foot]) continue;
    const kick = side * Math.cos(s * 16) * 2.4;
    steer(rd, [foot], 0.2 * ease, () => ({ x: speed(hip, 0) + dx * kick, y: undefined, z: speed(hip, 2) + dz * kick })); // prettier-ignore
  }
}
