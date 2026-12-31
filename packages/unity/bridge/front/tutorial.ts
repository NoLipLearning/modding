/** The step of the ride-along that is up now, for Front/Hud/Tutorial.cs: `TutorialFacts`. */
import type { World } from '@ci/sim';

export function tutorialFacts(w: World) {
  const steps = w.incident.tutorial;
  const n = w.mission.tut?.step;
  const s = n === undefined ? undefined : steps?.[n];
  if (!s) return null;
  return { n, total: steps!.length, id: s.id, caption: s.caption, skips: w.incident.id === 'ride-along' };
}
