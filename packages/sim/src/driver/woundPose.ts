import type { Driver } from '../types';

/**
 * How a wound shows in the way someone stands and moves: a limp on the hit leg, a shot arm that
 * hangs, a hunch with a hand pressed to a torso wound, a stagger with a hand to the head. These are
 * offsets on top of whatever pose the person is in, read from the wound record (`d.wounds`), so
 * both co-op players and the replay see the same thing. Nothing here rolls dice.
 */

/** Seconds someone staggers after a hit to the head. */
export const STAGGER_S = 2.5;
/** A torso wound slows how fast they can turn by this much. */
export const HUNCH_TURN = 0.6;

const sum = (d: Driver, a: number, b: number) => (d.wounds[a] ?? 0) + (d.wounds[b] ?? 0);
export const legHurt = (d: Driver, side: 'L' | 'R'): boolean =>
  (side === 'L' ? sum(d, 7, 8) : sum(d, 9, 10)) > 0;
export const armHurt = (d: Driver, side: 'L' | 'R'): boolean =>
  (side === 'L' ? sum(d, 3, 4) : sum(d, 5, 6)) > 0;
export const torsoHurt = (d: Driver): boolean => sum(d, 1, 2) > 0;
/** Both hits on one leg: that leg cannot carry them. */
export const legGone = (d: Driver, hitDamage: number): boolean =>
  sum(d, 7, 8) >= hitDamage * 2 || sum(d, 9, 10) >= hitDamage * 2;

/** States where the body is upright and its arms are its own to move. */
const UPRIGHT = new Set<string>(['standing', 'holding', 'hands_up', 'flee', 'armed', 'reaching']);

/** Adds the wound offsets to `out` (a pose, 16 angles). `running` is the stride phase when on the move. */
export function woundPose(d: Driver, out: number[], t: number, running: number | null): void {
  if (d.bleed <= 0 || d.hp <= 0) return;
  const upright = UPRIGHT.has(d.state);
  const hurtL = legHurt(d, 'L');
  const hurtR = legHurt(d, 'R');
  if (running !== null && (hurtL || hurtR)) {
    // A limp: the hit leg takes a short stiff step, the body dips onto it and leans forward.
    const s = Math.sin(running);
    for (const [hurt, hip, knee, sign] of [
      [hurtL, 12, 13, 1],
      [hurtR, 14, 15, -1],
    ] as const) {
      if (!hurt) continue;
      out[hip] = (out[hip] ?? 0) - s * sign * 0.9 * 0.6;
      out[knee] = Math.min(out[knee] ?? 0, 0.35);
      out[0] = (out[0] ?? 0) - Math.max(0, -s * sign) * 0.07;
    }
    out[2] = (out[2] ?? 0) + 0.18;
  } else if (upright && (hurtL || hurtR)) {
    // Standing: the weight comes off the hit leg.
    if (hurtL) {
      out[12] = (out[12] ?? 0) - 0.18;
      out[13] = (out[13] ?? 0) + 0.38;
    }
    if (hurtR) {
      out[14] = (out[14] ?? 0) - 0.18;
      out[15] = (out[15] ?? 0) + 0.38;
    }
    out[0] = (out[0] ?? 0) - 0.015;
  }
  if (!upright) return;
  const armed = d.gunOut || d.knifeOut;
  // A shot arm hangs, whatever the rest of the body is doing. The gun hand keeps its job while it
  // still holds a weapon.
  const hangL = armHurt(d, 'L');
  const hangR = armHurt(d, 'R') && !armed;
  if (hangL) {
    out[6] = 0.08;
    out[7] = 0.06;
    out[8] = -0.05;
  }
  if (hangR) {
    out[9] = 0.08;
    out[10] = -0.06;
    out[11] = -0.05;
  }
  if (torsoHurt(d)) {
    // Hunched over, a free hand pressed to the wound.
    out[2] = (out[2] ?? 0) + 0.3;
    out[4] = (out[4] ?? 0) + 0.12;
    if (!hangL) {
      out[6] = -0.55;
      out[7] = -0.4;
      out[8] = -1.7;
    } else if (!hangR && !armed) {
      out[9] = -0.55;
      out[10] = 0.4;
      out[11] = -1.7;
    }
  }
  const stagger = d.staggerUntil - t;
  if (stagger > 0) {
    // A graze to the head: they reel, a hand goes up to it.
    const k = Math.min(1, stagger / 0.5);
    out[2] = (out[2] ?? 0) + Math.sin(t * 7) * 0.16 * k;
    out[3] = (out[3] ?? 0) + Math.sin(t * 4.3) * 0.2 * k;
    out[4] = (out[4] ?? 0) + 0.2 * k;
    if (!hangL && !torsoHurt(d)) {
      out[6] = -2.5 * k + (out[6] ?? 0) * (1 - k);
      out[7] = 0.35 * k + (out[7] ?? 0) * (1 - k);
      out[8] = -2.1 * k + (out[8] ?? 0) * (1 - k);
    } else if (!hangR && !armed) {
      out[9] = -2.5 * k + (out[9] ?? 0) * (1 - k);
      out[10] = -0.35 * k + (out[10] ?? 0) * (1 - k);
      out[11] = -2.1 * k + (out[11] ?? 0) * (1 - k);
    }
  }
}
