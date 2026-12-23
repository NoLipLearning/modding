import type { Vec3 } from '@ci/shared';
import { canAct, canGesture } from './dialogue/gestures';
import { say } from './dialogue/floor';
import { yellFrom } from './fireCrew';
import { SMOKE_LINES } from './fireCrewLines';
import { smokeAt } from './fires';
import { scenePlaying } from './scene';
import { actBeat } from './stage';
import type { World } from './types';

/**
 * Whoever is standing in the smoke of a fire coughs, over and over, until they are out of it, and in
 * between they complain about it. It does nobody any harm and changes nothing they were doing.
 */
export type Smoke = {
  /** When each person coughs next. Missing: they are in clean air. */
  next: Record<string, number>;
  /** When somebody may complain next (one at a time, or it is all anybody says), and what has been said. */
  moan: number;
  said: number[];
};
/** How deep in it somebody has to be before it gets to them. */
const CHOKES = 0.2;
const COUGH_S = 1.3;

export function updateSmoke(world: World): void {
  if (!world.fires?.length) return;
  const s = (world.smoke ??= { next: {}, moan: 0, said: [] });
  const breathe = (who: string, at: Vec3, able: boolean, every: readonly [number, number], oi?: number) => {
    if (!able || smokeAt(world, at.x, at.z) < CHOKES) {
      delete s.next[who];
      return false;
    }
    const due = (s.next[who] ??= world.t + world.rng.range(0.4, every[1]));
    if (world.t < due) return false;
    s.next[who] = world.t + COUGH_S + world.rng.range(every[0], every[1]);
    world.events.push({
      t: world.t,
      type: 'cough',
      who,
      at: { x: at.x, y: 1.35, z: at.z },
      dur: COUGH_S,
      ...(oi ? { oi } : {}),
    });
    return true;
  };

  for (const [i, o] of world.officers.entries())
    breathe(i ? `officer${i}` : 'officer', o.pos, o.alive && !o.down, [5, 9], i);

  const people = [
    ['driver', world.driver] as const,
    ...world.extras.map((d, i) => [`extra${i + 1}`, d] as const),
    ...world.civilians.map((c) => [c.id, c] as const),
  ];
  for (const [who, p] of people) {
    // A driver has the window down for the stop, so the car is no help.
    if (!breathe(who, p.pos, canAct(world, who) && p.state !== 'gone', [2, 5])) continue;
    if (canGesture(world, who)) actBeat(world, who, { do: 'cough', face: 'disgusted' });
    if (world.t < s.moan || scenePlaying(world)) continue;
    const left = SMOKE_LINES.map((_, n) => n).filter((n) => !s.said.includes(n));
    if (!left.length) continue;
    const n = world.rng.pick(left);
    const text = SMOKE_LINES[n]!;
    const civ = 'temper' in p ? undefined : who;
    const line = civ
      ? ({ type: 'speak', who: 'civilian', civ, text } as const)
      : ({
          type: 'speak',
          who: 'driver',
          text,
          ...(who === 'driver' ? {} : { si: Number(who.slice(5)) }),
        } as const);
    // Said once they have got their breath back, if nobody is in the middle of something.
    say(world, line, { how: 'remark', beat: COUGH_S });
    s.said.push(n);
    s.moan = world.t + world.rng.range(6, 11);
  }

  const c = world.fireCrew;
  c?.men.forEach((m, i) => {
    const able = !m.gone && m.act !== 'down' && m.act !== 'fallen';
    if (breathe(`fire:${i}`, m.pos, able, [2.5, 7]) && world.rng.next() < 0.35) yellFrom(world, i, 'smoke');
  });
}
