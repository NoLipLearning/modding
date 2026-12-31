/** What there is to do on a call, for Front/Hud/Objectives.cs: `ObjectivesFacts`. */
import type { World } from '@ci/sim';
import { objectivesFor } from '../../../client/src/hud/objectives';
import { idOf } from './id';

export const objectivesFacts = (w: World) => ({
  world: idOf(w),
  t: w.t,
  nudge: w.mission.nudge?.level,
  crew: w.officers.length > 1,
  list: objectivesFor(w).map((o, i) => ({
    text: o.text,
    state: w.mission.objectives[i] ?? 'active',
    optional: !!o.optional,
    now: !!o.now,
    due: !!o.now && w.mission.flags.includes(o.now),
  })),
});
