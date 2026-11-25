import type { World } from './types';

export function endMission(world: World, delay: number): void {
  if (world.mission.ended) return;
  world.mission.ended = true;
  world.mission.endAt = world.t + delay;
}

export function radio(world: World, text: string): void {
  world.events.push({ t: world.t, type: 'radio', text });
}

/** Plays the incident's scheduled dispatch lines. */
export function updateDispatch(world: World): void {
  const next = world.incident.dispatch[world.mission.dispatchIdx];
  if (next && world.t >= next.at) {
    world.mission.dispatchIdx += 1;
    radio(world, next.text);
  }
}
