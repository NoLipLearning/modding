import { layGestures, ragdollSkeleton, type Face, type Frame, type Legs, type LimpBody } from '@ci/sim';
import { mouths } from '../audio/mouthTrack';
import { eyeState } from './attention';
import { elsewhere } from './elsewhere';
import { performanceAt } from './expression';
import type { Look } from './gaze';
import type { HumanView } from './humanView';
import type { LifeInput } from './life';

/** Everybody is too busy watching a weapon to act with their whole body. */
export const weaponOut = (f: Frame): boolean =>
  [f.officer, ...(f.others ?? [])].some((o) => o.weapon > 0) ||
  [f.driver, ...(f.extras ?? [])].some((d) => d.gunOut || d.knifeOut);

/** For `applyLivePose`: the arms somebody was shot in. The right one keeps hold of whatever is in it. */
export const hurtArms = (
  f: Frame,
  who: string | undefined,
  holding: boolean,
): Pick<LifeInput, 'hurtArms' | 'handsFull'> => {
  const a = who === undefined ? undefined : f.arms?.[who];
  const hangs = holding ? (a?.replace('R', '') as Legs | '' | undefined) : a;
  return hangs ? { hurtArms: hangs, ...(holding ? { handsFull: true } : {}) } : {};
};

/**
 * Poses and gives a face to anybody who isn't a suspect or a bystander: a medic, a firefighter, the dog's
 * handler, somebody walking by. `who` is their name in the frame's `acting` (sim/src/others.ts), which
 * holds the same face and gestures a suspect has. A new kind of person only needs to be drawn with this.
 */
export function drawOther(
  h: HumanView,
  who: string,
  f: Frame,
  seed: number,
  p: {
    pose: readonly number[];
    /** Knocked down: the limp body they fell as, in place of the pose. */
    limp?: LimpBody | undefined;
    x: number;
    z: number;
    yaw: number;
    /** Where they look, unless what they are doing has them look at something. */
    eyes: Look | LifeInput['lookAt'];
    /** Somebody talking near them, who comes before what they are watching. */
    heard?: Look | null | undefined;
    /** How high their own eyes are. */
    tall?: number;
    armsHeld?: boolean;
    holding?: boolean;
    /** Hurt or out cold: no acting. */
    face?: Face | undefined;
    /** Whose recording moves their mouth, and how far it is open for a noise with no recording. */
    slot?: string | undefined;
    open?: number;
    /** Both hands closed round something of their own (the drone pilot's goggles and sticks). */
    clasp?: boolean;
  },
): void {
  // A face full of pepper spray hurts, whoever's it is.
  const blind = !!f.reels?.[who]?.[2];
  const face = p.face ?? (blind ? 'pain' : undefined);
  const a = face ? undefined : f.acting?.[who];
  const pose = p.pose.slice();
  const fingers = a?.beats && layGestures(pose, a.beats, f.t, { arms: a.hands ?? 'both', seed });
  const grip = p.clasp ? (['clasp', 'clasp'] as const) : fingers;
  const mouth = (p.slot ? mouths.read(p.slot) : 0) || (p.open ?? 0);
  const eyes = face ? null : (p.heard ?? a?.gaze ?? p.eyes);
  if (p.limp) h.applySkeleton(ragdollSkeleton(elsewhere.limp?.(who, f, p.limp) ?? p.limp), f.t);
  else
    h.applyLivePose(pose, {
      t: f.t,
      who,
      x: p.x,
      z: p.z,
      yaw: p.yaw,
      lookAt: eyes,
      ...(a ? { voice: mouth & 3 } : {}),
      // Knocked off balance by a car, and limping after one.
      ...(f.reels?.[who] ? { reel: f.reels[who]! } : {}),
      ...(f.limps?.[who] ? { limp: f.limps[who]! } : {}),
      ...hurtArms(f, who, !!p.holding || !!h.carry.kind()),
      ...(p.tall ? { eyes: p.tall } : {}),
      ...(p.armsHeld ? { armsHeld: true } : {}),
      ...(grip ? { fingers: grip } : {}),
      ...(a ? { acting: { off: weaponOut(f), holding: !!p.holding } } : {}),
    });
  h.update(f.t);
  h.setFace(
    face,
    mouth,
    a ? eyeState(f.t, seed, { x: p.x, z: p.z }, p.yaw, f.officer.pos) : 0,
    performanceAt(a?.expression, f.t, face),
    { speaking: p.slot ? mouths.speaking(p.slot) : undefined, gaze: eyes, blind },
  );
}
