/** A Patrol Shift as its officer needs it, for Front/Hud/ShiftHud.cs: `ShiftFacts`. */
import { pendingCall, shiftWorld, stationAt, type Shift } from '@ci/sim';

export function shiftFacts(s: Shift) {
  const o = shiftWorld(s).officer;
  const c = pendingCall(s);
  const scene = s.call ? s.calls.find((x) => x.state === 'onScene') : undefined;
  const way = c?.state === 'enRoute' ? c : undefined;
  // Fog of Paperwork: until they are on scene, the terminal shows what dispatch said.
  const told = way && (way.told ?? way);
  return {
    t: s.t,
    length: s.length,
    offeredAt: c?.state === 'offered' ? c.offeredAt : undefined,
    ride: !!s.opts.tutorial,
    home: !!s.home,
    onCall: !!s.call,
    byeAt: s.bye?.at,
    freeRoam: !!s.opts.freeRoam,
    seated: !!o.seated,
    name: o.name,
    scene: scene && { kind: scene.kind, address: scene.address, at: scene.at },
    way: way && { kind: told!.kind, address: told!.address, at: way.at },
    pos: o.pos,
    station: s.home ? stationAt(s) : undefined,
    mods: s.opts.mods ?? [],
  };
}
