import { followUps, isAsk, lineLabel, louderNext, quickLines, sceneOffers, swarmUp, type LineId, type World } from '@ci/sim'; // prettier-ignore

/**
 * The lines under the crosshair (Hud/Quick.cs), best first. `was`: the ids that went over with the picture before. The list on
 * the screen is still that one while this picture is drawn, so those come along under `also`, as they read now.
 */
export function quickFacts(w: World, was: readonly LineId[] = []) {
  const lines = quickLines(w);
  const fresh = followUps(w);
  const line = (id: LineId) => ({
    id,
    label: lineLabel(w, id),
    loud: !isAsk(id) && louderNext(w, id),
    fresh: fresh.includes(id),
  });
  return {
    lines: lines.map(line),
    also: was.filter((id) => !lines.includes(id)).map(line),
    scene: sceneOffers(w).length > 0,
    swarm: swarmUp(w),
  };
}
