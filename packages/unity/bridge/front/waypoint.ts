/** Where there is to go, for Front/Hud/Waypoint.cs: `WaypointFacts`. */
import { pendingCall, pursuitInfo, shiftWorld, sightNow, type Shift, type World } from '@ci/sim';
import { idOf } from './id';

export function waypointFacts(w: World, shift?: Shift | null) {
  const c = shift ? pendingCall(shift) : null;
  const here = !!shift && shiftWorld(shift) === w;
  const call = c?.state === 'enRoute' ? { at: c.at, label: c.address } : undefined;
  const chase = call && here ? pursuitInfo(w) : null;
  const sight = shift && here && !c ? sightNow(shift) : null;
  return {
    call,
    here,
    chase:
      chase?.phase === 'coming' || chase?.phase === 'chase' ? { at: chase.at, left: chase.left } : undefined,
    sight: sight ? { at: sight.pos, label: sight.sight.label } : undefined,
    patrol: !!w.opts.patrol,
    alive: w.officer.alive,
    seated: !!w.officer.seated,
    ended: !!w.mission.ended,
    nudge: w.mission.nudge?.level,
    pos: w.officer.pos,
    driver: w.driver.pos,
    // A co-op resync keeps the recording when it swaps the world for the server's copy.
    recording: idOf(w.frames),
  };
}
