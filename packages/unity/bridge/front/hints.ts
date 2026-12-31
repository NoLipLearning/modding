import { canClear, commandEnabled, commandTarget, fleetCar, lowOnAmmo, needsFix, sceneChoices, sceneHasCall, seatOf, someoneInView, type World } from '@ci/sim'; // prettier-ignore
import { shownClock } from '../../../client/src/render/timeOfDay';
import { whichWorld } from './which';

/** What the player has done so far on this call, counted, for the hints that go away once they are learned. */
function done(w: World) {
  const n = { search: 0, ammo: 0, repair: 0, talk: 0, reload: 0, codeFour: 0, trunk: 0 };
  for (const e of w.events) {
    if ((e.oi ?? 0) !== 0) continue;
    if (e.type === 'search') n.search++;
    if (e.type === 'cmd' && (e.id === 'ammo' || e.id === 'repair')) n[e.id]++;
    else if (e.type === 'cmd' || e.type === 'ask') n.talk++;
    else if (e.type === 'reload') n.reload++;
    else if (e.type === 'end' && e.reason === 'cleared') n.codeFour++;
    else if (e.type === 'stripTaken') n.trunk++;
  }
  return n;
}

/** What the key hints look at (Hud/Hints.cs). */
export function hintsFacts(w: World) {
  const o = w.officer;
  const d = w.driver;
  const seat = seatOf(w, 0);
  const car = seat?.car ?? fleetCar(w);
  const clock = w.scene?.clock ?? shownClock(w.incident.clock);
  return {
    world: whichWorld(w),
    t: w.t,
    done: done(w),
    alive: o.alive,
    ended: !!w.mission.ended,
    patrol: !!w.opts.patrol,
    ...(clock === undefined ? {} : { clock }),
    // The officer.
    crouch: !!o.crouch,
    light: o.fl,
    pace: Math.hypot(o.vel.x, o.vel.z),
    weapon: o.weapon,
    ammo: o.ammo,
    mags: o.mags,
    taser: o.taser,
    taserSpares: o.taserSpares,
    reloadUntil: o.reloadUntil,
    strip: !!o.strip,
    // His car.
    ...(seat ? { seat: seat.seat, speed: seat.car.speed, lights: !!seat.car.lights } : {}),
    broken: !!car && needsFix(car),
    fleet: !!w.fleet,
    fleetBusy: !!w.fleet?.jobs.length,
    canRepair: commandEnabled(w, 'repair'),
    canAmmo: commandEnabled(w, 'ammo'),
    lowAmmo: lowOnAmmo(w),
    ...(w.pursuit ? { pursuit: w.pursuit.phase } : {}),
    strips: !!w.strips?.length,
    // The one he deals with.
    state: d.state,
    hp: d.hp,
    near: Math.hypot(d.pos.x - o.pos.x, d.pos.z - o.pos.z),
    shot: w.events.some((e) => e.type === 'shot' && e.by === 'driver' && w.t - e.t < 3),
    searched: w.events.some((e) => e.type === 'search'),
    noted: w.events.some((e) => e.type === 'note'),
    canClear: canClear(w),
    watching: sceneHasCall(w) && !sceneChoices(w).length,
    bystander: commandTarget(w).kind === 'civilian',
    inView: someoneInView(w),
  };
}
