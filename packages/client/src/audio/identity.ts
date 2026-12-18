import type { World } from '@ci/sim';
import type { VoiceId, SimEvent, Vec3 } from '@ci/shared';
import cast from './cast.json';
import { playClip, clipSoon, hasVariant } from './clips';
const people: Record<string, { driver: string; civilian: Record<string, string> }> = cast;
const extras = ['Clerk', 'Patron', 'Student', 'Manager'];
export const reactions = { pain: 'Ow!', scream: 'Aaaah!', gasp: 'Ugh!' };
export function person(id: string, civ?: string, si = 0) {
  if (civ) return people[id]?.civilian[civ] ?? 'civilian';
  return si ? extras[(si - 1) % extras.length]! : (people[id]?.driver ?? 'driver');
}
export function actorFor(w: World, e: SimEvent, voice: VoiceId) {
  if (e.type === 'radio' && e.from?.toLowerCase() === 'dale') return 'Dale';
  if (voice === 'officer' && e.oi) return 'Coop';
  if (voice === 'driver') return person(w.incident.id, undefined, e.si);
  if (voice === 'civilian' && e.type === 'speak' && e.civ) return person(w.incident.id, e.civ);
  return voice;
}
export function warmActors(w: World) {
  const actors = new Set([person(w.incident.id), ...w.civilians.map((c) => person(w.incident.id, c.id))]);
  for (const a of actors)
    for (const t of Object.values(reactions)) if (hasVariant(t, 'driver', a)) void clipSoon(t, 'driver', a);
}
const last = new WeakMap<World, Map<string, number>>();
export function react(w: World, e: SimEvent, kind: keyof typeof reactions, at: Vec3, civ?: string) {
  const actor = person(w.incident.id, civ, e.si);
  const text = reactions[kind];
  if (!hasVariant(text, 'driver', actor)) return false;
  const times = last.get(w) ?? new Map<string, number>();
  last.set(w, times);
  const target = civ ?? 'driver' + (e.si ?? 0);
  if (w.t - (times.get(target) ?? -1) < 0.42) return true;
  const clip = playClip(text, 'driver', 0.85, undefined, 1, at, 0, actor);
  if (clip) times.set(target, w.t);
  return !!clip;
}
