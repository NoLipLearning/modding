/** What Front/Hud/FpvHud.cs draws of a drone: `FpvFacts`. `f` as its own pilot has it (`fpvOf`). */
import type { Frame } from '@ci/sim';

export const fpvFacts = (f: NonNullable<Frame['fpv']>) => ({
  phase: f.phase,
  why: f.why,
  at: f.at,
  battery: f.battery,
  alt: f.pos.y,
  roll: f.roll,
  snow: f.snow,
  speed: f.speed,
  dead: f.dead,
  lost: f.lost,
  left: f.left,
  every: f.every,
  full: f.full,
  score: f.score,
  caught: f.caught,
  swipes: f.swipes,
  ammo: f.ammo,
  combo: f.combo,
  best: f.best,
  apart: f.apart,
  close: f.close,
  netted: f.netted,
});
