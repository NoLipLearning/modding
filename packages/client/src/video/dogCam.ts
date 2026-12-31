import { lerp, wrapAngle } from '@ci/shared';
import type { Frame } from '@ci/sim';
import { frameIndex } from './frames';

/**
 * The K9's own chest camera for the incident video. It is worked out from the frames around `t` alone
 * (a soft average over a moment before and after), so it runs smoothly through thinned-out recordings
 * and is the same after a seek.
 */
export type DogShot = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };

/** Chest height, and how far ahead of his middle the lens sits at a run (closer in when he stands). */
const CHEST_M = 0.45;
const AHEAD_M = 0.3;
/** Strides a second at a full gallop. */
const STRIDES = 2.6;
/** Half the stretch of time averaged over (seconds): his place, and the way he faces. */
const PLACE_S = 0.18;
const TURN_S = 0.5;
const STEPS = 60;

type Spot = { t: number; x: number; z: number; yaw: number; look: number };
type Key = 'x' | 'z' | 'yaw' | 'look';

/** How far up he looks: at whoever pets him, down at the man he has, otherwise ahead, at the pants. */
const lookOf = (mode: string) => (mode === 'pet' ? 0.42 : mode === 'tug' ? -0.18 : 0.12);

/** The dog in every kept frame around `t`, with his turns added up so they never jump by a full circle. */
function spotsNear(frames: readonly Frame[], t: number): Spot[] {
  const out: Spot[] = [];
  for (let i = frameIndex(frames, t - 1); i < frames.length; i++) {
    const { t: at, k9 } = frames[i]!;
    if (k9) {
      const yaw = out.length ? out[out.length - 1]!.yaw : k9.dog.yaw;
      out.push({
        t: at,
        x: k9.dog.pos.x,
        z: k9.dog.pos.z,
        yaw: yaw + wrapAngle(k9.dog.yaw - yaw),
        look: lookOf(k9.dog.mode),
      });
    }
    if (at > t + 1) break;
  }
  return out;
}

function spotAt(spots: readonly Spot[], t: number, key: Key): number {
  let i = 0;
  while (i < spots.length - 2 && spots[i + 1]!.t <= t) i++;
  const a = spots[i]!;
  const b = spots[i + 1] ?? a;
  return lerp(a[key], b[key], b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0);
}

/** The average around `t`, counting the middle most. */
function soft(spots: readonly Spot[], t: number, key: Key, half: number): number {
  let sum = 0;
  let all = 0;
  for (let i = 1; i < STEPS; i++) {
    const u = (i / STEPS) * 2 - 1;
    const w = 1 + Math.cos(Math.PI * u);
    sum += w * spotAt(spots, t + u * half, key);
    all += w;
  }
  return sum / all;
}

/** Where his camera is and looks at `t` (camera angles, as three.js turns them), or null without a dog. */
export function dogMount(frames: readonly Frame[], t: number) {
  if (!frames[frameIndex(frames, t)]?.k9) return null;
  const spots = spotsNear(frames, t);
  const at = (s: number) => [soft(spots, s, 'x', PLACE_S), soft(spots, s, 'z', PLACE_S)] as const;
  const [x, z] = at(t);
  const [x0, z0] = at(t - 0.15);
  const [x1, z1] = at(t + 0.15);
  const run = Math.min(1, Math.hypot(x1 - x0, z1 - z0) / 0.3 / 5);
  const yaw = soft(spots, t, 'yaw', TURN_S);
  return { x, z, run, yaw, look: soft(spots, t, 'look', TURN_S) };
}

export function dogShot(frames: readonly Frame[], t: number): DogShot | null {
  const mount = dogMount(frames, t);
  if (!mount) return null;
  const { x, z, run, yaw, look } = mount;
  const ahead = AHEAD_M * (0.3 + 0.7 * run);
  const leg = t * STRIDES * 2 * Math.PI;
  return {
    x: x + Math.sin(yaw) * ahead,
    y: CHEST_M + run * 0.05 * Math.sin(leg),
    z: z + Math.cos(yaw) * ahead,
    yaw: yaw + Math.PI,
    pitch: look + run * 0.045 * Math.cos(leg),
    roll: run * 0.03 * Math.sin(leg / 2),
  };
}
