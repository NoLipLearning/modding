import { addOfficer, emptyInput, type PlayerInput, type World } from '../src/index';
import type { Flight } from '../src/fpv';
import { fpvCall } from './fpvCall';

/** The drone call with `n` officers. */
export const crewCall = (seed: number, n: number): World => {
  const w = fpvCall(seed);
  for (let i = 1; i < n; i++) addOfficer(w, `Pilot ${i + 1}`);
  return w;
};
export const droneOf = (w: World, k: number): Flight => (k ? w.fpv!.wing[k - 1]! : w.fpv!);
/** Everybody goes after one of the two, taking turns, a little off as a person is; `nets`: and shoots. */
export const pilotBot = (w: World, k: number, nets = false): PlayerInput => {
  const f = w.fpv!;
  if (f.phase !== 'fly') return emptyInput(w, k);
  const x = droneOf(w, k) ?? f;
  const i = f.runners[0].net ? 1 : f.runners[1].net ? 0 : (k + Math.floor(w.t / 5)) % 2;
  const d = i ? w.extras[0]! : w.driver;
  const [dx, dz] = [d.pos.x - x.pos.x, d.pos.z - x.pos.z];
  const near = Math.hypot(dx, dz);
  return {
    ...emptyInput(w, k),
    yaw: near < 1.6 ? x.yaw : Math.atan2(-dx, -dz) + 0.25 * Math.sin(w.t * 1.7 + k * 2 + w.seed),
    pitch: Math.atan2(d.pos.y + 1.75 - x.pos.y, Math.max(near, 2)),
    move: { x: 0, z: 1 },
    fire: nets && near < 10 && w.tick % 6 === k,
  };
};
