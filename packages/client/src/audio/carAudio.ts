import type { Frame, World } from '@ci/sim';
import { clipsPlaying } from './clips';
import { sfx } from './sfx';

type Near = { officer: { pos: { x: number; z: number } }; cars?: World['cars'] | Frame['cars'] };

/** How far the siren drops while anybody is talking: it never drowns a line. */
const SIREN_UNDER = 0.5;
/** The speed of sound (m/s), and how much more than real the pitch bends as a car goes by. */
const SOUND = 343;
const BEND = 1.3;

/** How loud sliding tyres are, and how far they drop while anybody is talking. */
const SQUEAL = 0.11;
const SQUEAL_UNDER = 0.45;

type Slider = { speed: number; drift?: number; hand?: boolean; input?: { handbrake?: boolean } };
/** Its back tyres are sliding over the road: the handbrake is on at speed, or the tail is out. */
export const tyresSlide = (c: Slider): boolean =>
  (Math.abs(c.drift ?? 0) > 0.14 && Math.abs(c.speed) > 2.5) ||
  (!!(c.hand ?? c.input?.handbrake) && Math.abs(c.speed) > 4);

/** The pitch a car's siren has here: over 1 coming at you, under 1 going away. */
export function passingPitch(
  car: { pos: { x: number; z: number }; yaw: number; speed: number },
  ear: { x: number; z: number },
): number {
  const dx = car.pos.x - ear.x;
  const dz = car.pos.z - ear.z;
  const d = Math.hypot(dx, dz);
  // In the car, or on top of it: it isn't coming or going.
  if (d < 1.5) return 1;
  const away = ((dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw)) / d) * car.speed;
  return SOUND / (SOUND + Math.max(-60, Math.min(60, away)) * BEND);
}

/**
 * Engines and sirens: the nearest car's engine by distance and speed, and the siren of the
 * nearest car that has it on, heard from where that car is. With no cars, the idling engine of the
 * call's parked car. `held`: the game is paused, so they all wait.
 */
export function carSounds(w: Near, held = false): void {
  if (held) {
    sfx.setSiren(0);
    sfx.setEngine(0);
    sfx.setSqueal(0);
    return;
  }
  const o = w.officer.pos;
  const cars = w.cars ?? [];
  const dist = (c: { pos: { x: number; z: number } }) => Math.hypot(c.pos.x - o.x, c.pos.z - o.z);
  if (!cars.length) {
    sfx.setSqueal(0);
    sfx.setSiren(0);
    sfx.setEngine(Math.min(0.05, 0.05 / (1 + Math.hypot(o.x + 4.4, o.z + 3) * 0.25)));
    return;
  }
  let car = cars[0]!;
  let loud: (typeof cars)[number] | null = null;
  for (const c of cars) {
    if (dist(c) < dist(car)) car = c;
    if (c.siren && (!loud || dist(c) < dist(loud))) loud = c;
  }
  const rev = Math.min(1, Math.abs(car.speed) / 24);
  sfx.setEngine(Math.min(0.08, (0.05 + rev * 0.05) / (1 + dist(car) * 0.25)), rev);
  const slider = cars.filter((c) => tyresSlide(c)).sort((a, b) => dist(a) - dist(b))[0];
  if (!slider) sfx.setSqueal(0);
  else
    sfx.setSqueal(
      ((clipsPlaying() > 0 ? SQUEAL_UNDER : 1) * SQUEAL * Math.min(1, 0.35 + Math.abs(slider.speed) / 14)) /
        (1 + dist(slider) * 0.12),
      Math.min(1, Math.abs(slider.speed) / 20),
    );
  if (!loud) return sfx.setSiren(0);
  const under = clipsPlaying() > 0 ? SIREN_UNDER : 1;
  sfx.setSiren(
    under / (1 + dist(loud) * 0.08),
    { x: loud.pos.x, y: loud.pos.y + 1.6, z: loud.pos.z },
    passingPitch(loud, o),
  );
}
