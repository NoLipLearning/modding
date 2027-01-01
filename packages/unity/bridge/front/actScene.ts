/** What `ActSceneUi` (Front/Ui) reads of a world while two players act out a scene; null when nobody acts. */
import { officerName, type World } from '@ci/sim';

export const actFacts = (w: World | null) =>
  w?.act
    ? {
        spot: w.opts.act?.spot,
        role: w.opts.act?.role,
        yes: w.act.yes,
        left: w.act.left,
        ended: !!w.mission.ended,
        officers: w.officers.map((o, i) => ({ name: officerName(o, i), here: !o.away && !o.ai })),
      }
    : null;
